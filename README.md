# dummyai-infra

AWS CDK infrastructure for DummyAI platform.

## Stack
- AWS CDK v2 (TypeScript)
- Core stack: S3 model artifacts, DynamoDB job tracking
- Notification stack: (planned) SQS → Lambda → SNS for job completion alerts

## Deploying
```bash
npm install
npm run build
npx cdk synth
npx cdk deploy
```
