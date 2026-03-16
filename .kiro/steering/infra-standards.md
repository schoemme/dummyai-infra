# DummyAI Infrastructure Standards

## Architecture
- All infrastructure is defined using AWS CDK v2 (TypeScript)
- Use L2 constructs where available; fall back to L1 only when necessary
- Every stack must have removal policies appropriate for the environment (DESTROY for dev, RETAIN for prod)

## Naming Convention
- Stack names: `DummyAi{Service}{Env}Stack` (e.g., `DummyAiApiProdStack`)
- Resource IDs: PascalCase, descriptive (e.g., `UserTable`, `ApiGateway`)

## Security
- No public S3 buckets
- All Lambda functions must have least-privilege IAM roles
- API Gateway must use Cognito or IAM authorization
- Enable encryption at rest for all data stores

## Monitoring
- Every Lambda must have CloudWatch alarms for errors and duration
- API Gateway must have access logging enabled
- Use X-Ray tracing for all services

## Testing
- CDK snapshot tests for every stack
- Integration tests for API endpoints
