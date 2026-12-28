using System.ComponentModel.DataAnnotations;
using Xunit;

public class CreateOrderRequestTests
{
  [Theory]
  [InlineData(1, "Buy", true)]
  [InlineData(5, "sell", true)]
  [InlineData(0, "Buy", false)]
  [InlineData(-5, "Buy", false)] // quantidade negativa aumentaria o saldo da conta
  [InlineData(1, "Hold", false)]
  public void Valida_quantidade_e_tipo(int quantity, string type, bool expected)
  {
    var request = new CreateOrderRequest { AccountId = 1, AssetId = 10, Quantity = quantity, Type = type };

    var valid = Validator.TryValidateObject(request, new ValidationContext(request), null, validateAllProperties: true);

    Assert.Equal(expected, valid);
  }
}
