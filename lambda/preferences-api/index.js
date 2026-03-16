const { DynamoDBClient, GetItemCommand, PutItemCommand } = require('@aws-sdk/client-dynamodb');

const dynamodb = new DynamoDBClient();
const TABLE_NAME = process.env.TABLE_NAME;

exports.handler = async (event) => {
  const method = event.httpMethod;

  try {
    if (method === 'GET') {
      const userId = event.queryStringParameters && event.queryStringParameters.userId;
      if (!userId) {
        return {
          statusCode: 400,
          body: JSON.stringify({ error: 'Missing userId query parameter' }),
        };
      }

      const result = await dynamodb.send(new GetItemCommand({
        TableName: TABLE_NAME,
        Key: {
          userId: { S: userId },
        },
      }));

      if (!result.Item) {
        return {
          statusCode: 404,
          body: JSON.stringify({ error: 'User preferences not found' }),
        };
      }

      return {
        statusCode: 200,
        body: JSON.stringify({
          userId: result.Item.userId.S,
          emailEnabled: result.Item.emailEnabled ? result.Item.emailEnabled.BOOL : false,
          smsEnabled: result.Item.smsEnabled ? result.Item.smsEnabled.BOOL : false,
        }),
      };
    }

    if (method === 'PUT') {
      const body = JSON.parse(event.body);
      const { userId, emailEnabled, smsEnabled } = body;

      if (!userId) {
        return {
          statusCode: 400,
          body: JSON.stringify({ error: 'Missing userId in request body' }),
        };
      }

      await dynamodb.send(new PutItemCommand({
        TableName: TABLE_NAME,
        Item: {
          userId: { S: userId },
          emailEnabled: { BOOL: !!emailEnabled },
          smsEnabled: { BOOL: !!smsEnabled },
        },
      }));

      return {
        statusCode: 200,
        body: JSON.stringify({ message: 'Preferences updated successfully' }),
      };
    }

    return {
      statusCode: 405,
      body: JSON.stringify({ error: 'Method not allowed' }),
    };
  } catch (err) {
    console.error('Error:', err);
    return {
      statusCode: 500,
      body: JSON.stringify({ error: 'Internal server error' }),
    };
  }
};
