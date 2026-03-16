import * as cdk from 'aws-cdk-lib';
import { Template } from 'aws-cdk-lib/assertions';
import { DummyAiCoreStack } from '../lib/core-stack';

test('Core Stack matches snapshot', () => {
  const app = new cdk.App();
  const stack = new DummyAiCoreStack(app, 'TestStack');
  const template = Template.fromStack(stack);
  expect(template.toJSON()).toMatchSnapshot();
});
