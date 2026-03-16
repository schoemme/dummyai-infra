import { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { DynamoDBClient, GetItemCommand, PutItemCommand } from '@aws-sdk/client-dynamodb';

const dynamo = new DynamoDBClient({});
const TABLE_NAME = process.env.PREFERENCES_TABLE!;

export async function handler(event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> {
  const userId = event.pathParameters?.userId;
  if (!userId) {
    return { statusCode: 400, body: JSON.stringify({ message: 'Missing userId path parameter' }) };
  }

  try {
    if (event.httpMethod === 'GET') {
      return await getPreferences(userId);
    } else if (event.httpMethod === 'PUT') {
      return await putPreferences(userId, event.body);
    } else {
      return { statusCode: 405, body: JSON.stringify({ message: 'Method not allowed' }) };
    }
  } catch (error) {
    console.error('Error processing request:', error);
    return { statusCode: 500, body: JSON.stringify({ message: 'Internal server error' }) };
  }
}

async function getPreferences(userId: string): Promise<APIGatewayProxyResult> {
  const result = await dynamo.send(new GetItemCommand({
    TableName: TABLE_NAME,
    Key: { userId: { S: userId } },
  }));

  if (!result.Item) {
    return { statusCode: 404, body: JSON.stringify({ message: 'Preferences not found' }) };
  }

  return {
    statusCode: 200,
    body: JSON.stringify({
      userId: result.Item.userId?.S,
      email: result.Item.email?.S,
      phone: result.Item.phone?.S,
      emailEnabled: result.Item.emailEnabled?.BOOL ?? false,
      smsEnabled: result.Item.smsEnabled?.BOOL ?? false,
    }),
  };
}

async function putPreferences(userId: string, body: string | null): Promise<APIGatewayProxyResult> {
  if (!body) {
    return { statusCode: 400, body: JSON.stringify({ message: 'Missing request body' }) };
  }

  const { email, phone, emailEnabled, smsEnabled } = JSON.parse(body);

  await dynamo.send(new PutItemCommand({
    TableName: TABLE_NAME,
    Item: {
      userId: { S: userId },
      email: { S: email ?? '' },
      phone: { S: phone ?? '' },
      emailEnabled: { BOOL: emailEnabled ?? false },
      smsEnabled: { BOOL: smsEnabled ?? false },
    },
  }));

  return {
    statusCode: 200,
    body: JSON.stringify({ message: 'Preferences updated', userId }),
  };
}
