# DummyAI Architecture Decision: New Notification Service

## Context
DummyAI needs a notification service that sends email and SMS alerts when AI model inference jobs complete. The architecture discussion concluded:

## Requirements
1. SQS queue receives completion events from the ML pipeline
2. Lambda processes events and routes to SNS topics (email vs SMS)
3. DynamoDB table tracks notification preferences per user
4. API Gateway endpoint for users to manage their notification preferences
5. CloudWatch alarms for queue depth and Lambda errors

## Constraints
- Must be in us-east-1 (same region as ML pipeline)
- Must support 10,000+ notifications per hour at peak
- Email via SES, SMS via SNS
- User preferences stored in DynamoDB with on-demand capacity
