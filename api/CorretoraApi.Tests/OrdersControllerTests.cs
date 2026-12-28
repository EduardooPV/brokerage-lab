using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using NSubstitute;
using RabbitMQ.Client;
using Xunit;

public sealed class OrdersControllerTests : IDisposable
{
  private readonly SqliteConnection _sqlite = new("DataSource=:memory:");
  private readonly IConnection _rabbit = Substitute.For<IConnection>();
  private readonly AppDbContext _context;
  private readonly OrdersController _controller;

  public OrdersControllerTests()
  {
    // SQLite em memória em vez do provider InMemory: a criação de ordem usa transação de verdade.
    _sqlite.Open();
    _context = NewContext();
    _context.Database.EnsureCreated();
    _context.Accounts.Add(new Account { Id = 1, Balance = 1000m });
    _context.Assets.Add(new Asset { Id = 10, Name = "PETR4", Price = 100m });
    _context.SaveChanges();

    _controller = new OrdersController(_context, new OrderPublisher(_rabbit));
  }

  public void Dispose()
  {
    _context.Dispose();
    _sqlite.Dispose();
  }

  [Fact]
  public async Task CreateOrder_debita_o_saldo_e_publica_na_fila()
  {
    var result = await _controller.CreateOrder(Request(quantity: 3), Guid.NewGuid());

    var response = Assert.IsType<CreateOrderResponse>(Assert.IsType<AcceptedResult>(result).Value);
    Assert.Equal(3, response.Quantity);
    Assert.Equal(700m, await SavedBalance());

    await using var db = NewContext();
    var order = await db.Orders.SingleAsync();
    Assert.Equal(OrderStatus.Pending, order.Status);
    Assert.Equal(response.Id, order.Id);
    Assert.Equal(1, PublishedMessages());
  }

  [Fact]
  public async Task CreateOrder_com_a_mesma_chave_nao_debita_duas_vezes()
  {
    var key = Guid.NewGuid();

    await _controller.CreateOrder(Request(quantity: 3), key);
    var repeated = await _controller.CreateOrder(Request(quantity: 3), key);

    Assert.IsType<OkObjectResult>(repeated);
    Assert.Equal(700m, await SavedBalance());
    await using var db = NewContext();
    Assert.Equal(1, await db.Orders.CountAsync());
    Assert.Equal(1, PublishedMessages());
  }

  [Fact]
  public async Task CreateOrder_aceita_o_saldo_exato()
  {
    Assert.IsType<AcceptedResult>(await _controller.CreateOrder(Request(quantity: 10), Guid.NewGuid()));
    Assert.Equal(0m, await SavedBalance());
  }

  [Fact]
  public async Task CreateOrder_sem_saldo_nao_grava_nem_publica()
  {
    var result = await _controller.CreateOrder(Request(quantity: 11), Guid.NewGuid());

    Assert.IsType<BadRequestObjectResult>(result);
    await AssertNothingChanged();
  }

  [Theory]
  [InlineData(99, 10)]
  [InlineData(1, 99)]
  public async Task CreateOrder_com_conta_ou_ativo_inexistente_devolve_404(int accountId, int assetId)
  {
    var result = await _controller.CreateOrder(Request(accountId: accountId, assetId: assetId), Guid.NewGuid());

    Assert.IsType<NotFoundObjectResult>(result);
    await AssertNothingChanged();
  }

  [Fact]
  public async Task GetOrders_traz_o_nome_do_ativo()
  {
    await _controller.CreateOrder(Request(quantity: 2), Guid.NewGuid());

    var result = Assert.IsType<OkObjectResult>(await _controller.GetOrders());

    var order = Assert.Single(Assert.IsAssignableFrom<IEnumerable<OrderResponse>>(result.Value));
    Assert.Equal("PETR4", order.AssetName);
    Assert.Equal("Pending", order.Status);
  }

  private static CreateOrderRequest Request(int accountId = 1, int assetId = 10, int quantity = 1) =>
    new() { AccountId = accountId, AssetId = assetId, Quantity = quantity, Type = "Buy" };

  private AppDbContext NewContext() =>
    new(new DbContextOptionsBuilder<AppDbContext>().UseSqlite(_sqlite).Options);

  // Lê por outro contexto para conferir o que foi gravado, e não o que está em memória.
  private async Task<decimal> SavedBalance()
  {
    await using var db = NewContext();
    return (await db.Accounts.SingleAsync()).Balance;
  }

  // Cada publicação abre um canal.
  private int PublishedMessages() =>
    _rabbit.ReceivedCalls().Count(call => call.GetMethodInfo().Name == nameof(IConnection.CreateChannelAsync));

  private async Task AssertNothingChanged()
  {
    Assert.Equal(1000m, await SavedBalance());
    await using var db = NewContext();
    Assert.Equal(0, await db.Orders.CountAsync());
    Assert.Equal(0, PublishedMessages());
  }
}
