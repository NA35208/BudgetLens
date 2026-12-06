import app from "./app";
import { connectDatabase } from "./config/database";
import { env } from "./config/env";
import { ensureDemoDataSeeded } from "./services/seed.service";

const startServer = async (): Promise<void> => {
  try {
    await connectDatabase();
    await ensureDemoDataSeeded();

    app.listen(env.PORT, () => {
      console.log(`BudgetLens API running on http://localhost:${env.PORT}`);
      console.log(`Environment: ${env.NODE_ENV}`);
    });
  } catch (error) {
    console.error("Unable to start BudgetLens API:", error);
    process.exit(1);
  }
};

void startServer();
