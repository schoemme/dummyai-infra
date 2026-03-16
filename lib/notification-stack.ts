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

    // Dead Letter Queue
    const dlq = new sqs.Queue(this, 'JobCompletionDLQ', {
      encryption: sqs.QueueEncryption.SQS_MANAGED,
      retentionPeriod: cdk.Duration.days(14),
    });

    // SQS Queue for job completion events
    const queue = new sqs.Queue(this, 'JobCompletionQueue', {
      visibilityTimeout: cdk.Duration.seconds(300),
      encryption: sqs.QueueEncryption.SQS_MANAGED,
      deadLetterQueue: {
        queue: dlq,
        maxReceiveCount: 3,
      },
    });

    // SNS Topics
    const emailTopic = new sns.Topic(this, 'EmailNotificationTopic');
    const smsTopic = new sns.Topic(this, 'SmsNotificationTopic');

    // DynamoDB Table for notification preferences
    const preferencesTable = new dynamodb.Table(this, 'NotificationPreferencesTable', {
      partitionKey: { name: 'userId', type: dynamodb.AttributeType.STRING },
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
      encryption: dynamodb.TableEncryption.DEFAULT,
      removalPolicy: cdk.RemovalPolicy.DESTROY,
      pointInTimeRecoverySpecification: { pointInTimeRecoveryEnabled: true },
    });

    // Lambda: Notification Processor
    const notificationProcessor = new lambda.Function(this, 'NotificationProcessor', {
      runtime: lambda.Runtime.NODEJS_20_X,
      handler: 'index.handler',
      code: lambda.Code.fromAsset('lambda/notification-processor'),
      environment: {
        PREFERENCES_TABLE_NAME: preferencesTable.tableName,
        EMAIL_TOPIC_ARN: emailTopic.topicArn,
        SMS_TOPIC_ARN: smsTopic.topicArn,
      },
      tracing: lambda.Tracing.ACTIVE,
      timeout: cdk.Duration.seconds(30),
      memorySize: 256,
    });

    // Grant permissions - least privilege
    preferencesTable.grantReadData(notificationProcessor);
    emailTopic.grantPublish(notificationProcessor);
    smsTopic.grantPublish(notificationProcessor);

    // Add SQS event source
    notificationProcessor.addEventSource(new SqsEventSource(queue, {
      batchSize: 10,
    }));

    // Lambda: Preferences API Handler
    const preferencesApiHandler = new lambda.Function(this, 'PreferencesApiHandler', {
      runtime: lambda.Runtime.NODEJS_20_X,
      handler: 'index.handler',
      code: lambda.Code.fromAsset('lambda/preferences-api'),
      environment: {
        PREFERENCES_TABLE_NAME: preferencesTable.tableName,
      },
      tracing: lambda.Tracing.ACTIVE,
      timeout: cdk.Duration.seconds(10),
      memorySize: 128,
    });

    // Grant readWrite for CRUD operations
    preferencesTable.grantReadWriteData(preferencesApiHandler);

    // API Gateway access log group
    const apiLogGroup = new logs.LogGroup(this, 'NotificationApiAccessLogs', {
      removalPolicy: cdk.RemovalPolicy.DESTROY,
      retention: logs.RetentionDays.ONE_MONTH,
    });

    // API Gateway REST API
    const api = new apigateway.RestApi(this, 'NotificationApi', {
      restApiName: 'NotificationApi',
      deployOptions: {
        tracingEnabled: true,
        accessLogDestination: new apigateway.LogGroupLogDestination(apiLogGroup),
        accessLogFormat: apigateway.AccessLogFormat.jsonWithStandardFields(),
      },
    });

    const preferencesResource = api.root.addResource('preferences');
    const userIdResource = preferencesResource.addResource('{userId}');

    const lambdaIntegration = new apigateway.LambdaIntegration(preferencesApiHandler);

    userIdResource.addMethod('GET', lambdaIntegration, {
      authorizationType: apigateway.AuthorizationType.IAM,
    });

    userIdResource.addMethod('PUT', lambdaIntegration, {
      authorizationType: apigateway.AuthorizationType.IAM,
    });

    // CloudWatch Alarms

    // 1. Notification Processor Errors
    new cloudwatch.Alarm(this, 'NotificationProcessorErrors', {
      metric: notificationProcessor.metricErrors({
        period: cdk.Duration.seconds(300),
      }),
      threshold: 1,
      evaluationPeriods: 1,
      alarmDescription: 'Alarm when NotificationProcessor Lambda has errors',
    });

    // 2. Notification Processor Duration
    new cloudwatch.Alarm(this, 'NotificationProcessorDuration', {
      metric: notificationProcessor.metricDuration({
        period: cdk.Duration.seconds(300),
      }),
      threshold: 15000,
      evaluationPeriods: 2,
      alarmDescription: 'Alarm when NotificationProcessor Lambda duration exceeds 15s',
    });

    // 3. Queue Depth Alarm
    new cloudwatch.Alarm(this, 'QueueDepthAlarm', {
      metric: queue.metricApproximateNumberOfMessagesVisible({
        period: cdk.Duration.seconds(300),
      }),
      threshold: 1000,
      evaluationPeriods: 2,
      alarmDescription: 'Alarm when job completion queue depth exceeds 1000',
    });

    // 4. DLQ Alarm
    new cloudwatch.Alarm(this, 'DLQAlarm', {
      metric: dlq.metricApproximateNumberOfMessagesVisible({
        period: cdk.Duration.seconds(300),
      }),
      threshold: 1,
      evaluationPeriods: 1,
      alarmDescription: 'Alarm when dead-letter queue receives messages',
    });
  }
}
