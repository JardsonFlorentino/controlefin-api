import type { FastifyReply, FastifyRequest } from "fastify";
import prisma from "../../config/prisma";
import {
  confirmReceiptSchema,
  deleteTransactionSchema,
  receiptUploadUrlSchema,
} from "../../schemas/transaction.schema";
import {
  createReceiptDownloadUrl,
  createReceiptUploadUrl,
  deleteReceiptObject,
  isReceiptStorageConfigured,
} from "../../services/receiptStorage.service";

export const createTransactionReceiptUploadUrl = async (
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> => {
  const userId = request.userId;
  if (!userId) {
    reply.status(401).send({ message: "Unauthorized" });
    return;
  }

  const params = deleteTransactionSchema.safeParse(request.params);
  if (!params.success) {
    reply.status(400).send({ error: params.error.issues[0].message });
    return;
  }

  if (!isReceiptStorageConfigured()) {
    reply.status(503).send({ error: "Armazenamento de comprovantes (S3) não configurado." });
    return;
  }

  const body = receiptUploadUrlSchema.safeParse(request.body);
  if (!body.success) {
    reply.status(400).send({ error: body.error.issues[0].message });
    return;
  }

  const { id } = params.data;

  try {
    const transaction = await prisma.transaction.findFirst({
      where: { id, userId },
      select: { id: true },
    });

    if (!transaction) {
      reply.status(404).send({ error: "Transaction not found" });
      return;
    }

    const result = await createReceiptUploadUrl({
      userId,
      transactionId: id,
      fileName: body.data.fileName,
      contentType: body.data.contentType,
      fileSize: body.data.fileSize,
    });

    reply.status(200).send(result);
  } catch (err) {
    request.log.error({ err }, "Error creating receipt upload URL");
    reply.status(500).send({ error: "Internal Server Error" });
  }
};

export const confirmTransactionReceipt = async (
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> => {
  const userId = request.userId;
  if (!userId) {
    reply.status(401).send({ message: "Unauthorized" });
    return;
  }

  const params = deleteTransactionSchema.safeParse(request.params);
  if (!params.success) {
    reply.status(400).send({ error: params.error.issues[0].message });
    return;
  }

  const body = confirmReceiptSchema.safeParse(request.body);
  if (!body.success) {
    reply.status(400).send({ error: body.error.issues[0].message });
    return;
  }

  const { id } = params.data;
  const { receiptKey, receiptName } = body.data;
  const expectedPrefix = `receipts/${userId}/${id}/`;

  if (!receiptKey.startsWith(expectedPrefix)) {
    reply.status(400).send({ error: "Invalid receipt key for this transaction" });
    return;
  }

  try {
    const transaction = await prisma.transaction.findFirst({
      where: { id, userId },
      select: { id: true, receiptKey: true },
    });

    if (!transaction) {
      reply.status(404).send({ error: "Transaction not found" });
      return;
    }

    if (transaction.receiptKey && transaction.receiptKey !== receiptKey) {
      await deleteReceiptObject(transaction.receiptKey);
    }

    const updated = await prisma.transaction.update({
      where: { id },
      data: { receiptKey, receiptName },
    });

    reply.status(200).send(updated);
  } catch (err) {
    request.log.error({ err }, "Error confirming receipt upload");
    reply.status(500).send({ error: "Internal Server Error" });
  }
};

export const getTransactionReceiptUrl = async (
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> => {
  const userId = request.userId;
  if (!userId) {
    reply.status(401).send({ message: "Unauthorized" });
    return;
  }

  const params = deleteTransactionSchema.safeParse(request.params);
  if (!params.success) {
    reply.status(400).send({ error: params.error.issues[0].message });
    return;
  }

  if (!isReceiptStorageConfigured()) {
    reply.status(503).send({ error: "Armazenamento de comprovantes (S3) não configurado." });
    return;
  }

  const { id } = params.data;

  try {
    const transaction = await prisma.transaction.findFirst({
      where: { id, userId },
      select: { id: true, receiptKey: true, receiptName: true },
    });

    if (!transaction) {
      reply.status(404).send({ error: "Transaction not found" });
      return;
    }

    if (!transaction.receiptKey) {
      reply.status(404).send({ error: "No receipt attached to this transaction" });
      return;
    }

    const { url, expiresIn } = await createReceiptDownloadUrl(transaction.receiptKey);

    reply.status(200).send({
      url,
      receiptName: transaction.receiptName,
      expiresIn,
    });
  } catch (err) {
    request.log.error({ err }, "Error generating receipt download URL");
    reply.status(500).send({ error: "Internal Server Error" });
  }
};

export const deleteTransactionReceipt = async (
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> => {
  const userId = request.userId;
  if (!userId) {
    reply.status(401).send({ message: "Unauthorized" });
    return;
  }

  const params = deleteTransactionSchema.safeParse(request.params);
  if (!params.success) {
    reply.status(400).send({ error: params.error.issues[0].message });
    return;
  }

  const { id } = params.data;

  try {
    const transaction = await prisma.transaction.findFirst({
      where: { id, userId },
      select: { id: true, receiptKey: true },
    });

    if (!transaction) {
      reply.status(404).send({ error: "Transaction not found" });
      return;
    }

    if (transaction.receiptKey && isReceiptStorageConfigured()) {
      await deleteReceiptObject(transaction.receiptKey);
    }

    await prisma.transaction.update({
      where: { id },
      data: { receiptKey: null, receiptName: null },
    });

    reply.status(200).send({ message: "Receipt deleted successfully" });
  } catch (err) {
    request.log.error({ err }, "Error deleting receipt");
    reply.status(500).send({ error: "Internal Server Error" });
  }
};
