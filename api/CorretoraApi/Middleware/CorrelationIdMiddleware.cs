public class CorrelationIdMiddleware(RequestDelegate next)
{
  public async Task InvokeAsync(HttpContext context)
  {
    var correlationId = context.Request.Headers["x-correlation-id"].FirstOrDefault()
      ?? Guid.NewGuid().ToString();

    context.Items["CorrelationId"] = correlationId;
    context.Response.Headers["x-correlation-id"] = correlationId;

    using (Serilog.Context.LogContext.PushProperty("CorrelationId", correlationId))
    {
      await next(context);
    }
  }
}