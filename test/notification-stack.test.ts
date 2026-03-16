import * as cdk from 'aws-cdk-lib';
import { Template } from 'aws-cdk-lib/assertions';
import { DummyAiNotificationStack } from '../lib/notification-stack';

test('NotificationStack matches snapshot', () => {
  const app = new cdk.App();
  const stack = new DummyAiNotificationStack(app, 'TestNotificationStack');
  const template = Template.fromStack(stack);
  expect(template.toJSON()).toMatchSnapshot();
});
