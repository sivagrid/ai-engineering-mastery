# NestJS conventions

- Constructor injection with explicit tokens: `constructor(@Inject(OrdersService) private readonly orders: OrdersService) {}`.
  (tsx/Vitest/esbuild don't emit decorator metadata; explicit tokens work everywhere.)
- Validate input with Zod in the controller: `const parsed = CreateOrder.safeParse(body); if (!parsed.success) throw new BadRequestException(...)`.
- Services contain business logic; repositories wrap persistence; controllers stay thin.
- Errors: throw domain errors; the global filter maps them to RFC 9457 problem details.
- Every endpoint gets an e2e test for the happy path and one validation failure.
