import * as cdk from 'aws-cdk-lib';
import { Template } from 'aws-cdk-lib/assertions';
import { DummyAiCoreStack } from '../lib/core-stack';

test('CoreStack matches snapshot', () => {
  const app = new cdk.App();
  const stack = new DummyAiCoreStack(app, 'TestCoreStack');
  const template = Template.fromStack(stack);
  expect(template.toJSON()).toMatchSnapshot();
});
