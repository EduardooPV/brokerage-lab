using System.ComponentModel.DataAnnotations;

public class CreateOrderRequest
{
  /// <summary> ID único do cliente. </summary>
  public required int AccountId { get; set; }

  /// <summary>ID único do ativo.</summary>
  public int AssetId { get; set; }

  /// <summary>Quantidade de ativos na ordem.</summary>
  [Range(1, int.MaxValue, ErrorMessage = "A quantidade deve ser maior que zero.")]
  public int Quantity { get; set; }

  /// <summary>Tipo da operação: Buy ou Sell.</summary>
  [RegularExpression("(?i:buy|sell)", ErrorMessage = "O tipo deve ser Buy ou Sell.")]
  public required string Type { get; set; }
}