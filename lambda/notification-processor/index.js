const { DynamoDBClient, GetItemCommand } = require('@aws-sdk/client-dynamodb');
const { SNSClient, PublishCommand } = require('@aws-sdk/client-sns');

const dynamodb = new DynamoDBClient();
const sns = new SNSClient();

const TABLE_NAME = process.env.TABLE_NAME;
const EMAIL_TOPIC_ARN = process.env.EMAIL_TOPIC_ARN;
const SMS_TOPIC_ARN = process.env.SMS_TOPIC_ARN;

exports.handler = async (event) => {
  for (const record of event.Records) {
    const body = JSON.parse(record.body);
    const { userId, jobId } = body;

    // Look up user preferences
    const getItemResult = await dynamodb.send(new GetItemCommand({
      TableName: TABLE_NAME,
      Key: {
        userId: { S: userId },
      },
    }));

    const item = getItemResult.Item;
    if (!item) {
      console.log(`No preferences found for user ${userId}, skipping`);
      continue;
    }

    const message = JSON.stringify({
      userId,
      jobId,
      message: `Your inference job ${jobId} has completed.`,
    });

    // Send email notification if preferred
    if (item.emailEnabled && item.emailEnabled.BOOL) {
      await sns.send(new PublishCommand({
        TopicArn: EMAIL_TOPIC_ARN,
        Message: message,
        Subject: `Job ${jobId} Complete`,
      }));
      console.log(`Email notification sent for user ${userId}, job ${jobId}`);
    }

    // Send SMS notification if preferred
    if (item.smsEnabled && item.smsEnabled.BOOL) {
      await sns.send(new PublishCommand({
        TopicArn: SMS_TOPIC_ARN,
        Message: message,
      }));
      console.log(`SMS notification sent for user ${userId}, job ${jobId}`);
    }
  }

  return { statusCode: 200, body: 'Processed' };
};
