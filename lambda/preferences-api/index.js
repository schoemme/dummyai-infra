const { DynamoDBClient } = require('@aws-sdk/client-dynamodb');
const { DynamoDBDocumentClient, GetCommand, PutCommand } = require('@aws-sdk/lib-dynamodb');

const ddbClient = new DynamoDBClient({});
const docClient = DynamoDBDocumentClient.from(ddbClient);

const PREFERENCES_TABLE_NAME = process.env.PREFERENCES_TABLE_NAME;

const response = (statusCode, body) => ({
  statusCode,
  headers: {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
  },
  body: JSON.stringify(body),
});

exports.handler = async (event) => {
  const httpMethod = event.httpMethod;
  const userId = event.pathParameters && event.pathParameters.userId;

  if (!userId) {
    return response(400, { error: 'Missing userId path parameter' });
  }

  try {
    if (httpMethod === 'GET') {
      const result = await docClient.send(new GetCommand({
        TableName: PREFERENCES_TABLE_NAME,
        Key: { userId },
      }));

      if (!result.Item) {
        return response(404, { error: `Preferences not found for user ${userId}` });
      }

      return response(200, result.Item);
    }

    if (httpMethod === 'PUT') {
      const body = JSON.parse(event.body || '{}');

      const item = {
        userId,
        email: body.email || '',
        phone: body.phone || '',
        channels: body.channels || [],
        enabled: body.enabled !== undefined ? body.enabled : true,
        updatedAt: new Date().toISOString(),
      };

      await docClient.send(new PutCommand({
        TableName: PREFERENCES_TABLE_NAME,
        Item: item,
      }));

      return response(200, item);
    }

    return response(405, { error: `Method ${httpMethod} not allowed` });
  } catch (error) {
    console.error('Error processing request:', error);
    return response(500, { error: 'Internal server error' });
  }
};
