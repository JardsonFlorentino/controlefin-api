import type { FastifyInstance } from "fastify";
import { env } from "../config/env";
import categoryRoutes from "./category.routes";
import transactionRoutes from "./transaction.routes";
import creditCardRoutes from "./creditCard.routes";
import bankAccountRoutes from "./bankAccount.routes";

async function routes(fastify: FastifyInstance): Promise<void> {

    fastify.get('/health', async () => {
        return {
            status: 'ok',
            message: 'ControleFin API is up and running!',
            storageConfigured: Boolean(env.AWS_S3_BUCKET),
        };
    });

    fastify.register(categoryRoutes, { prefix: '/categories' });
    fastify.register(transactionRoutes, { prefix: '/transactions' });
    fastify.register(creditCardRoutes, { prefix: '/credit-cards' });
    fastify.register(bankAccountRoutes, { prefix: '/bank-accounts' });

}



export default routes
