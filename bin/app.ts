#!/usr/bin/env node
import * as cdk from 'aws-cdk-lib';
import { DummyAiCoreStack } from '../lib/core-stack';
import { DummyAiNotificationStack } from '../lib/notification-stack';

const app = new cdk.App();

const coreStack = new DummyAiCoreStack(app, 'DummyAiCoreDevStack', {
  env: { account: '123456789012', region: 'us-east-1' },
});

new DummyAiNotificationStack(app, 'DummyAiNotificationDevStack', {
  env: { account: '123456789012', region: 'us-east-1' },
});
