using System.Security.Claims;
using System.Security.Cryptography;
using Microsoft.AspNetCore.Identity;
using ProjetFullstack.Authentication;
using ProjetFullstack.Models;

namespace ProjetFullstack.Data;

public static class IdentitySeeder
{
    private const string DefaultAdminEmail = "admin@factory-twin.com";

    public static async Task SeedAsync(IServiceProvider services)
    {
        var roleManager = services.GetRequiredService<RoleManager<IdentityRole<Guid>>>();
        var userManager = services.GetRequiredService<UserManager<ApplicationUser>>();
        var configuration = services.GetRequiredService<IConfiguration>();
        var logger = services.GetRequiredService<ILoggerFactory>().CreateLogger("IdentitySeeder");

        foreach (var role in new[] { "User", "Admin" })
        {
            if (await roleManager.RoleExistsAsync(role))
                continue;

            var result = await roleManager.CreateAsync(new IdentityRole<Guid> { Name = role });
            EnsureSucceeded(result, $"création du rôle '{role}'");
        }

        var section = configuration.GetSection("InitialAdmin");
        var adminEmail = section["Email"] is { Length: > 0 } email ? email : DefaultAdminEmail;

        var admin = await userManager.FindByEmailAsync(adminEmail);

        if (admin == null)
        {
            var configuredPassword = section["Password"];
            var generated = string.IsNullOrWhiteSpace(configuredPassword);
            var password = generated ? GeneratePassword() : configuredPassword!;

            admin = new ApplicationUser
            {
                UserName = adminEmail,
                Email = adminEmail,
                FirstName = section["FirstName"] is { Length: > 0 } first ? first : "Admin",
                LastName = section["LastName"] is { Length: > 0 } last ? last : "Usine",
                EmailConfirmed = true,
                IsActive = true,
                CreatedAt = DateTime.UtcNow,
                UpdatedAt = DateTime.UtcNow
            };

            EnsureSucceeded(await userManager.CreateAsync(admin, password), "création de l'administrateur");

            // Mot de passe provisoire : à remplacer dès la première connexion
            EnsureSucceeded(
                await userManager.AddClaimAsync(admin, new Claim(AuthClaims.MustChangePassword, "true")),
                "marquage du mot de passe provisoire");

            if (generated)
            {
                logger.LogWarning(
                    "Compte administrateur initial créé. Identifiant : {Email} / mot de passe provisoire : {Password} " +
                    "(à changer à la première connexion ; ce message ne sera plus affiché).",
                    adminEmail,
                    password);
            }
            else
            {
                logger.LogInformation(
                    "Compte administrateur initial créé : {Email} (mot de passe défini par la configuration InitialAdmin).",
                    adminEmail);
            }
        }

        if (!await userManager.IsInRoleAsync(admin, "Admin"))
        {
            EnsureSucceeded(await userManager.AddToRoleAsync(admin, "Admin"), "attribution du rôle Admin");
        }
    }

    private static void EnsureSucceeded(IdentityResult result, string action)
    {
        if (result.Succeeded)
            return;

        throw new Exception(
            $"Erreur lors de la {action} : " +
            string.Join(", ", result.Errors.Select(e => e.Description)));
    }

    // 20 caractères, respecte la politique de mots de passe (maj., min., chiffre, symbole)
    private static string GeneratePassword()
    {
        const string upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
        const string lower = "abcdefghijkmnopqrstuvwxyz";
        const string digits = "23456789";
        const string symbols = "!#$%&*+-=?@";
        const string all = upper + lower + digits + symbols;

        var chars = new List<char>
        {
            upper[RandomNumberGenerator.GetInt32(upper.Length)],
            lower[RandomNumberGenerator.GetInt32(lower.Length)],
            digits[RandomNumberGenerator.GetInt32(digits.Length)],
            symbols[RandomNumberGenerator.GetInt32(symbols.Length)]
        };

        while (chars.Count < 20)
            chars.Add(all[RandomNumberGenerator.GetInt32(all.Length)]);

        // Mélange (Fisher-Yates)
        for (var i = chars.Count - 1; i > 0; i--)
        {
            var j = RandomNumberGenerator.GetInt32(i + 1);
            (chars[i], chars[j]) = (chars[j], chars[i]);
        }

        return new string(chars.ToArray());
    }
}
