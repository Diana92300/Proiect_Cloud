import { DeleteObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { TextractClient, DetectDocumentTextCommand } from "@aws-sdk/client-textract";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DeleteCommand, DynamoDBDocumentClient, GetCommand, PutCommand, QueryCommand } from "@aws-sdk/lib-dynamodb";
import { v4 as uuidv4 } from "uuid";

const region = process.env.AWS_REGION || "us-east-1";
const bucketName = process.env.RECEIPTS_BUCKET;
const tableName = process.env.RECEIPTS_TABLE;

const s3Client = new S3Client({ region });
const textractClient = new TextractClient({ region });
const dynamoClient = DynamoDBDocumentClient.from(new DynamoDBClient({ region }));

const jsonHeaders = {
  "Content-Type": "application/json",
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Content-Type,Authorization",
  "Access-Control-Allow-Methods": "GET,POST,DELETE,OPTIONS"
};

function response(statusCode, body) {
  return {
    statusCode,
    headers: jsonHeaders,
    body: JSON.stringify(body)
  };
}

function getUserId(event) {
  const userId = event?.requestContext?.authorizer?.jwt?.claims?.sub;

  if (!userId) {
    throw Object.assign(new Error("Missing authenticated user."), { statusCode: 401 });
  }

  return userId;
}

function safeFileName(fileName) {
  return String(fileName || "receipt")
    .replace(/[/\\?%*:|"<>]/g, "-")
    .replace(/\s+/g, "-")
    .slice(0, 120);
}

function parseJsonBody(event) {
  try {
    return JSON.parse(event.body || "{}");
  } catch {
    throw Object.assign(new Error("Request body must be valid JSON."), { statusCode: 400 });
  }
}

function extractLines(textractResult) {
  return (textractResult.Blocks || [])
    .filter((block) => block.BlockType === "LINE" && block.Text)
    .map((block) => block.Text.trim())
    .filter(Boolean);
}

function normalizeNumber(value) {
  if (!value) return null;

  const cleaned = value.replace(/[^\d,.]/g, "");
  const lastComma = cleaned.lastIndexOf(",");
  const lastDot = cleaned.lastIndexOf(".");
  const decimalSeparator = lastComma > lastDot ? "," : ".";
  const normalized = cleaned
    .replace(new RegExp(`\\${decimalSeparator === "," ? "." : ","}`, "g"), "")
    .replace(decimalSeparator, ".");
  const number = Number.parseFloat(normalized);

  return Number.isFinite(number) ? number : null;
}

function extractStore(lines) {
  const ignored = /^(bon|factura|receipt|tax|cui|nr\.?|data|tel|www|email)/i;
  const candidate = lines.slice(0, 8).find((line) => line.length > 2 && !ignored.test(line));

  return candidate || lines[0] || "Unknown store";
}

function extractDate(text) {
  const patterns = [
    /\b(\d{4}[-/.]\d{1,2}[-/.]\d{1,2})\b/,
    /\b(\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4})\b/
  ];

  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match) return match[1];
  }

  return "";
}

function extractTotal(lines) {
  const totalPattern = /(total\s*(general|de plata|plata)?|suma\s*(totala)?|amount|grand\s*total)[^\d]*(\d+[.,]?\d*(?:[.,]\d{2})?)/i;
  const totalLine = [...lines].reverse().find((line) => totalPattern.test(line));

  if (totalLine) {
    const match = totalLine.match(totalPattern);
    return normalizeNumber(match?.[4]);
  }

  const amounts = lines
    .flatMap((line) => line.match(/\b\d{1,6}(?:[.,]\d{2})\b/g) || [])
    .map(normalizeNumber)
    .filter((value) => value !== null);

  return amounts.length ? Math.max(...amounts) : 0;
}

async function getReceipt(userId, receiptId) {
  const result = await dynamoClient.send(
    new GetCommand({
      TableName: tableName,
      Key: { userId, receiptId }
    })
  );

  return result.Item;
}

export async function uploadReceipt(event) {
  try {
    const userId = getUserId(event);
    const { fileName, fileType, fileContent } = parseJsonBody(event);

    if (!fileName || !fileType || !fileContent) {
      return response(400, { message: "fileName, fileType and fileContent are required." });
    }

    const receiptId = uuidv4();
    const cleanName = safeFileName(fileName);
    const s3Key = `${userId}/${receiptId}-${cleanName}`;
    const fileBuffer = Buffer.from(fileContent, "base64");

    await s3Client.send(
      new PutObjectCommand({
        Bucket: bucketName,
        Key: s3Key,
        Body: fileBuffer,
        ContentType: fileType
      })
    );

    const textractResult = await textractClient.send(
      new DetectDocumentTextCommand({
        Document: {
          S3Object: {
            Bucket: bucketName,
            Name: s3Key
          }
        }
      })
    );

    const lines = extractLines(textractResult);
    const extractedText = lines.join("\n");
    const receipt = {
      userId,
      receiptId,
      fileName: cleanName,
      fileType,
      s3Key,
      store: extractStore(lines),
      date: extractDate(extractedText),
      total: extractTotal(lines),
      extractedText,
      createdAt: new Date().toISOString()
    };

    await dynamoClient.send(
      new PutCommand({
        TableName: tableName,
        Item: receipt
      })
    );

    return response(201, receipt);
  } catch (error) {
    console.error("uploadReceipt error", error);
    return response(error.statusCode || 500, { message: error.message || "Could not upload receipt." });
  }
}

export async function getReceipts(event) {
  try {
    const userId = getUserId(event);
    const result = await dynamoClient.send(
      new QueryCommand({
        TableName: tableName,
        KeyConditionExpression: "userId = :userId",
        ExpressionAttributeValues: {
          ":userId": userId
        },
        ScanIndexForward: false
      })
    );

    const receipts = (result.Items || []).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));

    return response(200, { receipts });
  } catch (error) {
    console.error("getReceipts error", error);
    return response(error.statusCode || 500, { message: error.message || "Could not load receipts." });
  }
}

export async function getReceiptById(event) {
  try {
    const userId = getUserId(event);
    const receiptId = event.pathParameters?.id;

    if (!receiptId) {
      return response(400, { message: "Receipt id is required." });
    }

    const receipt = await getReceipt(userId, receiptId);

    if (!receipt) {
      return response(404, { message: "Receipt not found." });
    }

    return response(200, receipt);
  } catch (error) {
    console.error("getReceiptById error", error);
    return response(error.statusCode || 500, { message: error.message || "Could not load receipt." });
  }
}

export async function deleteReceipt(event) {
  try {
    const userId = getUserId(event);
    const receiptId = event.pathParameters?.id;

    if (!receiptId) {
      return response(400, { message: "Receipt id is required." });
    }

    const receipt = await getReceipt(userId, receiptId);

    if (!receipt) {
      return response(404, { message: "Receipt not found." });
    }

    await s3Client.send(
      new DeleteObjectCommand({
        Bucket: bucketName,
        Key: receipt.s3Key
      })
    );

    await dynamoClient.send(
      new DeleteCommand({
        TableName: tableName,
        Key: { userId, receiptId }
      })
    );

    return response(200, { message: "Receipt deleted successfully." });
  } catch (error) {
    console.error("deleteReceipt error", error);
    return response(error.statusCode || 500, { message: error.message || "Could not delete receipt." });
  }
}
