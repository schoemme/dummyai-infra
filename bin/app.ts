#!/usr/bin/env node
import * as cdk from 'aws-cdk-lib';
import { DummyAiCoreStack } from '../lib/core-stack';

const app = new cdk.App();

new DummyAiCoreStack(app, 'DummyAiCoreDevStack', {
  env: { account: '123456789012', region: 'us-east-1' },
});
