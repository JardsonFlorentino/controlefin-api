import awsLambdaFastify from "@fastify/aws-lambda";
import app from "./app";
import initializeFirebaseAdmin from "./config/firebase";

initializeFirebaseAdmin();

const proxy = awsLambdaFastify(app);

export const handler = async (
  event: Parameters<typeof proxy>[0],
  context: Parameters<typeof proxy>[1],
) => {
  if (context) {
    context.callbackWaitsForEmptyEventLoop = false;
  }
  return proxy(event, context);
};
