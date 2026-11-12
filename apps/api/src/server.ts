import app from "./app";
import { env } from "./config/env";
import { connectDatabase } from "./database/connect";

async function bootstrap() {
  try {
    await connectDatabase();
    app.listen(env.port, () => {
      console.log(`API listening at http://localhost:${env.port}`);
    });
  } catch (error) {
    console.error("Failed to start API:", error);
    process.exit(1);
  }
}

void bootstrap();
