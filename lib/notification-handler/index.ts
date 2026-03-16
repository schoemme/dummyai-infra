import { SQSEvent } from 'aws-lambda';
import { SNSClient, PublishCommand } from '@aws-sdk/client-sns';
import { DynamoDBClient, GetItemCommand } from '@aws-sdk/client-dynamodb';

const sns = new SNSClient({});
const dynamo = new DynamoDBClient({});

interface NotificationPreferences {
  email?: string;
  phone?: string;
  emailEnabled: boolean;
  smsEnabled: boolean;
}

export async function handler(event: SQSEvent): Promise<void> {
  for (const record of event.Records) {
    const { jobId, userId, status } = JSON.parse(record.body);

    const prefs = await getPreferences(userId);
    if (!prefs) continue;

    const message = `Your DummyAI job ${jobId} has ${status}.`;

    if (prefs.emailEnabled && prefs.email) {
      await sns.send(new PublishCommand({
        TopicArn: process.env.EMAIL_TOPIC_ARN,
        Message: message,
        Subject: `DummyAI Job ${status}`,
        MessageAttributes: { email: { DataType: 'String', StringValue: prefs.email } },
      }));
    }

    if (prefs.smsEnabled && prefs.phone) {
      await sns.send(new PublishCommand({
        TopicArn: process.env.SMS_TOPIC_ARN,
        Message: message,
        PhoneNumber: prefs.phone,
      }));
    }
  }
}

async function getPreferences(userId: string): Promise<NotificationPreferences | null> {
  const result = await dynamo.send(new GetItemCommand({
    TableName: process.env.PREFERENCES_TABLE,
    Key: { userId: { S: userId } },
  }));
  if (!result.Item) return null;
  return {
    email: result.Item.email?.S,
    phone: result.Item.phone?.S,
    emailEnabled: result.Item.emailEnabled?.BOOL ?? false,
    smsEnabled: result.Item.smsEnabled?.BOOL ?? false,
  };
}
