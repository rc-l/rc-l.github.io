# Deploying the backend

The backend deploys automatically via GitHub Actions (`.github/workflows/deploy-backend.yml`) on every push to `main` that touches `backend/`. The workflow assumes an IAM role in your AWS account via GitHub OIDC — no long-lived AWS keys are stored in GitHub.

## One-time setup

### 1. GitHub OIDC provider in AWS
IAM → Identity providers → Add provider:
- Provider URL: `https://token.actions.githubusercontent.com`
- Audience: `sts.amazonaws.com`

### 2. IAM role
IAM → Roles → Create role → Web identity → the provider above.

Trust policy (any branch of this repo may assume the role):

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Principal": {
        "Federated": "arn:aws:iam::459422133663:oidc-provider/token.actions.githubusercontent.com"
      },
      "Action": "sts:AssumeRoleWithWebIdentity",
      "Condition": {
        "StringEquals": {
          "token.actions.githubusercontent.com:aud": "sts.amazonaws.com"
        },
        "StringLike": {
          "token.actions.githubusercontent.com:sub": "repo:rc-l/rc-l.github.io:*"
        }
      }
    }
  ]
}
```

Permissions policy (inline):

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "SamArtifactsBucket",
      "Effect": "Allow",
      "Action": ["s3:CreateBucket", "s3:GetBucketLocation", "s3:GetObject", "s3:PutObject", "s3:DeleteObject", "s3:ListBucket"],
      "Resource": ["arn:aws:s3:::aws-sam-cli-managed-default-*", "arn:aws:s3:::aws-sam-cli-managed-default-*/*"]
    },
    {
      "Sid": "CloudFormation",
      "Effect": "Allow",
      "Action": ["cloudformation:*"],
      "Resource": "*"
    },
    {
      "Sid": "LambdaAndApi",
      "Effect": "Allow",
      "Action": ["lambda:*", "apigateway:*"],
      "Resource": "*"
    },
    {
      "Sid": "DynamoDB",
      "Effect": "Allow",
      "Action": ["dynamodb:*"],
      "Resource": "arn:aws:dynamodb:*:*:table/arson-*"
    },
    {
      "Sid": "Scheduler",
      "Effect": "Allow",
      "Action": ["events:*", "scheduler:*"],
      "Resource": "*"
    },
    {
      "Sid": "Logs",
      "Effect": "Allow",
      "Action": ["logs:*"],
      "Resource": "arn:aws:logs:*:*:log-group:/aws/lambda/arson-*"
    },
    {
      "Sid": "SamRoles",
      "Effect": "Allow",
      "Action": ["iam:CreateRole", "iam:DeleteRole", "iam:GetRole", "iam:AttachRolePolicy", "iam:DetachRolePolicy", "iam:PutRolePolicy", "iam:DeleteRolePolicy", "iam:GetRolePolicy", "iam:TagRole", "iam:UntagRole", "iam:PassRole", "iam:CreateServiceLinkedRole"],
      "Resource": ["arn:aws:iam::459422133663:role/arson-*", "arn:aws:iam::459422133663:role/aws-sam-cli-managed-default-*", "arn:aws:iam::*:role/aws-service-role/*"]
    },
    {
      "Sid": "ReadOnlyInventory",
      "Effect": "Allow",
      "Action": ["iam:ListRoles", "iam:ListRolePolicies", "iam:ListAttachedRolePolicies", "sts:GetCallerIdentity"],
      "Resource": "*"
    }
  ]
}
```

### 3. Repository secrets
GitHub → repo Settings → Secrets and variables → Actions:
- `AWS_ROLE_ARN` — ARN of the role created above
- `AWS_REGION` — e.g. `eu-west-1`

## After the first deploy

Copy the `ApiEndpoint` output from the CloudFormation stack outputs and set it as `API_BASE_URL` in `docs/torn/userscripts/arson_optimizer/arson_optimizer.js`.

## Manual deploy (optional)

```bash
cd backend
sam build
sam deploy --guided
```
