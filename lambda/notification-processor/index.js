const { DynamoDBClient } = require('@aws-sdk/client-dynamodb');
const { DynamoDBDocumentClient, GetCommand } = require('@aws-sdk/lib-dynamodb');
const { SNSClient, PublishCommand } = require('@aws-sdk/client-sns');

const ddbClient = new DynamoDBClient({});
const docClient = DynamoDBDocumentClient.from(ddbClient);
const snsClient = new SNSClient({});

const PREFERENCES_TABLE_NAME = process.env.PREFERENCES_TABLE_NAME;
const EMAIL_TOPIC_ARN = process.env.EMAIL_TOPIC_ARN;
const SMS_TOPIC_ARN = process.env.SMS_TOPIC_ARN;

exports.handler = async (event) => {
  const results = [];

  for (const record of event.Records) {
    try {
      const body = JSON.parse(record.body);
      const { userId, jobId } = body;

      if (!userId || !jobId) {
        console.error('Missing userId or jobId in event body', body);
        continue;
      }

      const prefsResult = await docClient.send(new GetCommand({
        TableName: PREFERENCES_TABLE_NAME,
        Key: { userId },
      }));

      const preferences = prefsResult.Item;

      if (!preferences || !preferences.enabled) {
        console.log(`Notifications disabled or no preferences for user ${userId}`);
        continue;
      }

      const channels = preferences.channels || [];
      const message = JSON.stringify({
        userId,
        jobId,
        message: `Your inference job ${jobId} has completed.`,
      });

      for (const channel of channels) {
        if (channel === 'email' && EMAIL_TOPIC_ARN) {
          await snsClient.send(new PublishCommand({
            TopicArn: EMAIL_TOPIC_ARN,
            Subject: `Job ${jobId} Complete`,
            Message: message,
          }));
          console.log(`Email notification sent for user ${userId}, job ${jobId}`);
        } else if (channel === 'sms' && SMS_TOPIC_ARN) {
          await snsClient.send(new PublishCommand({
            TopicArn: SMS_TOPIC_ARN,
            Message: `Your inference job ${jobId} has completed.`,
          }));
          console.log(`SMS notification sent for user ${userId}, job ${jobId}`);
        }
      }

      results.push({ userId, jobId, status: 'processed' });
    } catch (error) {
      console.error('Error processing record:', error);
      throw error;
    }
  }

  return { batchItemFailures: [], results };
};
