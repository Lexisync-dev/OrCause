import { ValidationPipe } from "@nestjs/common";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import { accessConfig } from "@workflow/config";
import { DataSource } from "typeorm";
import { HttpErrorFilter } from "./common/filters/http-error.filter";
import { AccessGuard } from "./common/guards/access.guard";
import { canReview } from "./common/guards/approval-membership";
import { traceRequest } from "./common/middleware/request-tracing.middleware";
export function configureHttp(
  app: NestExpressApplication,
  access = accessConfig(),
) {
  app.use(traceRequest);
  // Preserve the exact signed bytes only for integration deliveries.
  app.useBodyParser("raw", {
    limit: "64kb",
    inflate: false,
    type: (req) =>
      req.method === "POST" &&
      /^\/webhooks\/(?:integration\/|(?:notion|slack\/events)(?:\?|$))/.test(
        req.url ?? "",
      ),
  });
  app.useBodyParser("raw", {
    limit: "1mb",
    inflate: false,
    type: (req) =>
      req.method === "POST" && /^\/webhooks\/github\//.test(req.url ?? ""),
  });
  app.useBodyParser("json", { limit: "256kb" });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      validationError: { target: false, value: false },
    }),
  );
  app.useGlobalGuards(
    new AccessGuard(access, (userId) =>
      canReview(app.get(DataSource).manager, userId),
    ),
  );
  app.useGlobalFilters(new HttpErrorFilter());
  if (!access.production) {
    const config = new DocumentBuilder()
      .setTitle("Workflow API")
      .setDescription(
        "Manage workflow graphs, published versions and execution history. Use bearer tokens in production.",
      )
      .setVersion("1")
      .addBearerAuth()
      .addSecurityRequirements("bearer")
      .build();
    SwaggerModule.setup(
      "docs",
      app,
      SwaggerModule.createDocument(app, config),
      { jsonDocumentUrl: "/docs/openapi.json" },
    );
  }
}
