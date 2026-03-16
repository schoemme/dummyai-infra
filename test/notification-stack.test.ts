import * as cdk from 'aws-cdk-lib';
import { Template } from 'aws-cdk-lib/assertions';
import { DummyAiNotificationStack } from '../lib/notification-stack';

describe('DummyAiNotificationStack', () => {
  let template: Template;

  beforeAll(() => {
    const app = new cdk.App();
    const stack = new DummyAiNotificationStack(app, 'TestNotificationStack', {
      env: { account: '123456789012', region: 'us-east-1' },
    });
    template = Template.fromStack(stack);
  });

  test('matches snapshot', () => {
    expect(template.toJSON()).toMatchSnapshot();
  });

  test('creates SQS queue with encryption', () => {
    template.hasResourceProperties('AWS::SQS::Queue', {
      VisibilityTimeout: 300,
      SqsManagedSseEnabled: true,
    });
  });

  test('creates dead-letter queue', () => {
    template.hasResourceProperties('AWS::SQS::Queue', {
      SqsManagedSseEnabled: true,
    });
  });

  test('creates main queue with DLQ redrive policy', () => {
    template.hasResourceProperties('AWS::SQS::Queue', {
      VisibilityTimeout: 300,
      RedrivePolicy: {
        maxReceiveCount: 3,
      },
    });
  });

  test('creates email SNS topic', () => {
    template.resourceCountIs('AWS::SNS::Topic', 2);
  });

  test('creates DynamoDB table with correct schema and billing', () => {
    template.hasResourceProperties('AWS::DynamoDB::Table', {
      KeySchema: [
        {
          AttributeName: 'userId',
          KeyType: 'HASH',
        },
      ],
      AttributeDefinitions: [
        {
          AttributeName: 'userId',
          AttributeType: 'S',
        },
      ],
      BillingMode: 'PAY_PER_REQUEST',
      PointInTimeRecoverySpecification: {
        PointInTimeRecoveryEnabled: true,
      },
    });
  });

  test('creates NotificationProcessor Lambda with correct configuration', () => {
    template.hasResourceProperties('AWS::Lambda::Function', {
      Runtime: 'nodejs20.x',
      Handler: 'index.handler',
      MemorySize: 256,
      Timeout: 30,
      TracingConfig: {
        Mode: 'Active',
      },
    });
  });

  test('creates PreferencesApiHandler Lambda with correct configuration', () => {
    template.hasResourceProperties('AWS::Lambda::Function', {
      Runtime: 'nodejs20.x',
      Handler: 'index.handler',
      MemorySize: 128,
      Timeout: 10,
      TracingConfig: {
        Mode: 'Active',
      },
    });
  });

  test('creates Lambda functions with required environment variables', () => {
    // NotificationProcessor should have all three env vars
    template.hasResourceProperties('AWS::Lambda::Function', {
      MemorySize: 256,
      Environment: {
        Variables: {
          PREFERENCES_TABLE_NAME: {},
          EMAIL_TOPIC_ARN: {},
          SMS_TOPIC_ARN: {},
        },
      },
    });

    // PreferencesApiHandler should have table name env var
    template.hasResourceProperties('AWS::Lambda::Function', {
      MemorySize: 128,
      Environment: {
        Variables: {
          PREFERENCES_TABLE_NAME: {},
        },
      },
    });
  });

  test('creates API Gateway REST API', () => {
    template.hasResourceProperties('AWS::ApiGateway::RestApi', {
      Name: 'NotificationApi',
    });
  });

  test('API Gateway methods use IAM authorization', () => {
    template.hasResourceProperties('AWS::ApiGateway::Method', {
      HttpMethod: 'GET',
      AuthorizationType: 'AWS_IAM',
    });

    template.hasResourceProperties('AWS::ApiGateway::Method', {
      HttpMethod: 'PUT',
      AuthorizationType: 'AWS_IAM',
    });
  });

  test('API Gateway has tracing enabled', () => {
    template.hasResourceProperties('AWS::ApiGateway::Stage', {
      TracingEnabled: true,
    });
  });

  test('creates CloudWatch alarm for Lambda errors', () => {
    template.hasResourceProperties('AWS::CloudWatch::Alarm', {
      Threshold: 1,
      EvaluationPeriods: 1,
      MetricName: 'Errors',
    });
  });

  test('creates CloudWatch alarm for Lambda duration', () => {
    template.hasResourceProperties('AWS::CloudWatch::Alarm', {
      Threshold: 15000,
      EvaluationPeriods: 2,
      MetricName: 'Duration',
    });
  });

  test('creates CloudWatch alarm for queue depth', () => {
    template.hasResourceProperties('AWS::CloudWatch::Alarm', {
      Threshold: 1000,
      EvaluationPeriods: 2,
      MetricName: 'ApproximateNumberOfMessagesVisible',
    });
  });

  test('creates CloudWatch alarm for DLQ messages', () => {
    template.hasResourceProperties('AWS::CloudWatch::Alarm', {
      Threshold: 1,
      EvaluationPeriods: 1,
      MetricName: 'ApproximateNumberOfMessagesVisible',
    });
  });

  test('creates SQS event source mapping for Lambda', () => {
    template.hasResourceProperties('AWS::Lambda::EventSourceMapping', {
      BatchSize: 10,
    });
  });

  test('creates four CloudWatch alarms total', () => {
    template.resourceCountIs('AWS::CloudWatch::Alarm', 4);
  });
});
