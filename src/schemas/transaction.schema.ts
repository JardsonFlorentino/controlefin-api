import { z } from "zod";
import { PaymentMethod, TransactionStatus, TransactionType } from "../generated/prisma/client";
import { bankAccountIdSchema } from "./bankAccount.schema";

export const monthQuerySchema = z.object({
  month: z.coerce.number().int().min(1).max(12),
  year: z.coerce.number().int().min(2000).max(2100),
});

const transactionFieldsSchema = z.object({
  description: z.string().min(1, "Description is required"),
  amount: z.number().positive("Amount must be a positive number"),
  date: z.union([z.string(), z.number(), z.date()]).pipe(z.coerce.date()),
  categoryId: z.string().uuid("Invalid category ID"),
  paymentMethod: z.enum(PaymentMethod),
  status: z.enum(TransactionStatus),
  dueDate: z.coerce.date().nullable().optional(),
  creditCardId: z.string().uuid().nullable().optional(),
  bankAccountId: bankAccountIdSchema.nullable().optional(),
});

export const createTransactionsSchema = transactionFieldsSchema.extend({
  type: z.enum(TransactionType),
  paymentMethod: transactionFieldsSchema.shape.paymentMethod.default("pix"),
  status: transactionFieldsSchema.shape.status.default("paid"),
  installments: z.number().int().min(1).max(24).default(1),
  repeatMonths: z.number().int().min(1).max(24).default(1),
});

export const updateTransactionSchema = transactionFieldsSchema.partial()
  .refine(data => Object.keys(data).length > 0, { message: "Provide at least one field to update" });

export const getTransactionsSchema = z.object({
    ...monthQuerySchema.partial().shape,
    type: z.enum(TransactionType).optional(),
    categoryId: z.string().uuid("Invalid category ID").optional(),
    status: z.enum(TransactionStatus).optional(),
    creditCardId: z.string().uuid().optional(),
    bankAccountId: bankAccountIdSchema.optional(),

})

export const getTransactionsSummarySchema = monthQuerySchema;

export const getHistoricalTransactionsSchema = monthQuerySchema.extend({
  months: z.coerce.number().int().min(1).max(12).optional(),
});

export const deleteTransactionSchema = z.object({
  id: z.string().uuid("Invalid transaction ID"),
});

export const receiptUploadUrlSchema = z.object({
  fileName: z.string().trim().min(1, "File name is required").max(180),
  contentType: z.enum(["image/jpeg", "image/png", "image/webp", "application/pdf"]),
  fileSize: z
    .number()
    .int()
    .positive("File size must be positive")
    .max(5 * 1024 * 1024, "File size must not exceed 5 MB"),
});

export const confirmReceiptSchema = z.object({
  receiptKey: z.string().min(1, "Receipt key is required").max(512),
  receiptName: z.string().trim().min(1, "Receipt name is required").max(180),
});

export type GetHistoricalTransactionsQuery = z.infer<typeof getHistoricalTransactionsSchema>;
export type GetTransactionsQuery = z.infer<typeof getTransactionsSchema>;
export type GetTransactionsSummaryQuery = z.infer<typeof getTransactionsSummarySchema>;
export type DeleteTransactionParams = z.infer<typeof deleteTransactionSchema>;
