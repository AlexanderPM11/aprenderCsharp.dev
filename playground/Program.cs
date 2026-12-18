using System.Reflection;
using System.Runtime.InteropServices.JavaScript;
using System.Text;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;

public partial class Runner
{
    private const int MaxOutput = 20_000;

    private static readonly CSharpParseOptions Parse = new(LanguageVersion.CSharp12);

    private static readonly MetadataReference[] References = LoadReferences();

    public static void Main() { }

    private static MetadataReference[] LoadReferences()
    {
        var assembly = typeof(Runner).Assembly;
        return assembly.GetManifestResourceNames()
            .Where(name => name.StartsWith("ref/"))
            .Select(name => MetadataReference.CreateFromStream(assembly.GetManifestResourceStream(name)!))
            .ToArray<MetadataReference>();
    }

    /// <summary>Compila y ejecuta el código. Devuelve lo que escribió o el motivo del fallo.</summary>
    [JSExport]
    public static async Task<string> Run(string code, string input)
    {
        var usings = "global using System; global using System.Collections.Generic; global using System.IO; "
            + "global using System.Linq; global using System.Threading; global using System.Threading.Tasks;";
        var compilation = CSharpCompilation.Create(
            "Ejemplo" + Guid.NewGuid().ToString("N"),
            [CSharpSyntaxTree.ParseText(usings, Parse), CSharpSyntaxTree.ParseText(code, Parse)],
            References,
            new CSharpCompilationOptions(OutputKind.ConsoleApplication,
                nullableContextOptions: NullableContextOptions.Enable, concurrentBuild: false));

        using var binary = new MemoryStream();
        var result = compilation.Emit(binary);
        if (!result.Success)
        {
            var errors = result.Diagnostics
                .Where(d => d.Severity == DiagnosticSeverity.Error)
                .Take(5)
                .Select(d => $"Línea {d.Location.GetLineSpan().StartLinePosition.Line + 1}: {d.GetMessage()}");
            return "No compila.\n" + string.Join("\n", errors);
        }

        var output = new StringWriter(new StringBuilder());
        var console = Console.Out;
        Console.SetOut(output);
        try
        {
            // En WebAssembly no hay consola de entrada real: ReadLine lee de este texto.
            Console.SetIn(new StringReader(input ?? string.Empty));
            var entry = Assembly.Load(binary.ToArray()).EntryPoint!;
            // Con "await" arriba, el punto de entrada generado bloquea el hilo, y el navegador
            // no lo permite. Se llama al método asíncrono que envuelve.
            var asyncMain = entry.DeclaringType!.GetMethod("<Main>$",
                BindingFlags.Static | BindingFlags.NonPublic | BindingFlags.Public);
            var main = asyncMain ?? entry;
            var returned = main.Invoke(null, main.GetParameters().Length == 0 ? null : [Array.Empty<string>()]);
            if (returned is Task task) await task;
        }
        catch (Exception error)
        {
            var cause = error is TargetInvocationException { InnerException: { } inner } ? inner : error;
            output.WriteLine($"El programa falló: {cause.GetType().Name}: {cause.Message}");
        }
        finally
        {
            Console.SetOut(console);
        }

        var text = output.ToString();
        return text.Length <= MaxOutput ? text : text[..MaxOutput] + "\n… (salida recortada)";
    }
}
