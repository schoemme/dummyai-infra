import * as cdk from 'aws-cdk-lib';
import * as sqs from 'aws-cdk-lib/aws-sqs';
import * as sns from 'aws-cdk-lib/aws-sns';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import * as apigateway from 'aws-cdk-lib/aws-apigateway';
import * as cloudwatch from 'aws-cdk-lib/aws-cloudwatch';
import * as logs from 'aws-cdk-lib/aws-logs';
import { SqsEventSource } from 'aws-cdk-lib/aws-lambda-event-sources';
import { Construct } from 'constructs';

export class DummyAiNotificationStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props?: cdk.StackProps) {
    super(scope, id, props);

    // Dead-letter queue
    const dlq = new sqs.Queue(this, 'JobCompletionDlq', {
      encryption: sqs.QueueEncryption.SQS_MANAGED,
      retentionPeriod: cdk.Duration.days(14),
    });

    // Main SQS queue with DLQ
    const queue = new sqs.Queue(this, 'JobCompletionQueue', {
      encryption: sqs.QueueEncryption.SQS_MANAGED,
      visibilityTimeout: cdk.Duration.seconds(60),
      deadLetterQueue: {
        queue: dlq,
        maxReceiveCount: 3,
      },
    });

    // SNS topics with encryption
    const emailTopic = new sns.Topic(this, 'EmailNotificationTopic', {
      masterKey: cdk.aws_kms.Alias.fromAliasName(this, 'EmailTopicKey', 'alias/aws/sns'),
    });

    const smsTopic = new sns.Topic(this, 'SmsNotificationTopic', {
      masterKey: cdk.aws_kms.Alias.fromAliasName(this, 'SmsTopicKey', 'alias/aws/sns'),
    });

    // DynamoDB table for user preferences
    const userPreferencesTable = new dynamodb.Table(this, 'UserPreferencesTable', {
      partitionKey: { name: 'userId', type: dynamodb.AttributeType.STRING },
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
      removalPolicy: cdk.RemovalPolicy.DESTROY,
      encryption: dynamodb.TableEncryption.AWS_MANAGED,
    });

    // Lambda: NotificationProcessor
    const notificationProcessor = new lambda.Function(this, 'NotificationProcessor', {
      runtime: lambda.Runtime.NODEJS_18_X,
      handler: 'index.handler',
      code: lambda.Code.fromAsset('lambda/notification-processor'),
      tracing: lambda.Tracing.ACTIVE,
      timeout: cdk.Duration.seconds(30),
      environment: {
        TABLE_NAME: userPreferencesTable.tableName,
        EMAIL_TOPIC_ARN: emailTopic.topicArn,
        SMS_TOPIC_ARN: smsTopic.topicArn,
      },
    });

    // SQS event source for Lambda
    notificationProcessor.addEventSource(new SqsEventSource(queue, {
      batchSize: 10,
    }));

    // Least-privilege IAM grants
    userPreferencesTable.grantReadData(notificationProcessor);
    emailTopic.grantPublish(notificationProcessor);
    smsTopic.grantPublish(notificationProcessor);

    // Lambda: PreferencesApiHandler
    const preferencesApiHandler = new lambda.Function(this, 'PreferencesApiHandler', {
      runtime: lambda.Runtime.NODEJS_18_X,
      handler: 'index.handler',
      code: lambda.Code.fromAsset('lambda/preferences-api'),
      tracing: lambda.Tracing.ACTIVE,
      timeout: cdk.Duration.seconds(30),
      environment: {
        TABLE_NAME: userPreferencesTable.tableName,
      },
    });

    // Grant read/write access to DynamoDB
    userPreferencesTable.grantReadWriteData(preferencesApiHandler);

    // API Gateway with access logging and X-Ray tracing
    const logGroup = new logs.LogGroup(this, 'NotificationApiAccessLog', {
      removalPolicy: cdk.RemovalPolicy.DESTROY,
      retention: logs.RetentionDays.ONE_MONTH,
    });

    const api = new apigateway.RestApi(this, 'NotificationApi', {
      deployOptions: {
        tracingEnabled: true,
        accessLogDestination: new apigateway.LogGroupLogDestination(logGroup),
        accessLogFormat: apigateway.AccessLogFormat.jsonWithStandardFields(),
      },
    });

    const preferencesResource = api.root.addResource('preferences');

    const lambdaIntegration = new apigateway.LambdaIntegration(preferencesApiHandler);

    preferencesResource.addMethod('GET', lambdaIntegration, {
      authorizationType: apigateway.AuthorizationType.IAM,
    });

    preferencesResource.addMethod('PUT', lambdaIntegration, {
      authorizationType: apigateway.AuthorizationType.IAM,
    });

    // CloudWatch Alarms

    // Lambda errors alarm
    new cloudwatch.Alarm(this, 'NotificationProcessorErrorsAlarm', {
      metric: notificationProcessor.metricErrors({
        period: cdk.Duration.minutes(1),
      }),
      threshold: 1,
      evaluationPeriods: 1,
      comparisonOperator: cloudwatch.ComparisonOperator.GREATER_THAN_OR_EQUAL_TO_THRESHOLD,
      alarmDescription: 'NotificationProcessor Lambda errors >= 1 in 1 minute',
    });

    // Lambda duration alarm
    new cloudwatch.Alarm(this, 'NotificationProcessorDurationAlarm', {
      metric: notificationProcessor.metricDuration({
        period: cdk.Duration.minutes(1),
      }),
      threshold: 30000,
      evaluationPeriods: 1,
      comparisonOperator: cloudwatch.ComparisonOperator.GREATER_THAN_OR_EQUAL_TO_THRESHOLD,
      alarmDescription: 'NotificationProcessor Lambda duration >= 30000ms',
    });

    // SQS queue depth alarm
    new cloudwatch.Alarm(this, 'JobCompletionQueueDepthAlarm', {
      metric: queue.metricApproximateNumberOfMessagesVisible({
        period: cdk.Duration.minutes(1),
      }),
      threshold: 1000,
      evaluationPeriods: 1,
      comparisonOperator: cloudwatch.ComparisonOperator.GREATER_THAN_OR_EQUAL_TO_THRESHOLD,
      alarmDescription: 'JobCompletionQueue depth >= 1000 messages',
    });
  }
}
