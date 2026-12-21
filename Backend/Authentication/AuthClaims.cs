namespace ProjetFullstack.Authentication;

public static class AuthClaims
{
    // Présente tant que l'utilisateur n'a pas remplacé son mot de passe provisoire
    // (admin initial, comptes créés par un administrateur). Copiée dans le JWT.
    public const string MustChangePassword = "must_change_password";
}
