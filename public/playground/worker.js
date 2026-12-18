// Corre aparte de la página: si el código entra en un bucle infinito, se puede cerrar.
// Importante: no escuchar mensajes hasta que .NET termine de arrancar, o el arranque se cuelga.
(async () => {
  try {
    const version = new URL(location.href).searchParams.get('v');
    const query = version ? `?v=${encodeURIComponent(version)}` : '';
    const { dotnet } = await import(`./_framework/dotnet.js${query}`);
    const { getAssemblyExports, getConfig } = await dotnet.create();
    const { Runner } = await getAssemblyExports(getConfig().mainAssemblyName);

    addEventListener('message', async ({ data }) => {
      try {
        postMessage({ type: 'result', text: await Runner.Run(data.code, data.input ?? '') });
      } catch (error) {
        postMessage({ type: 'result', text: `No se pudo ejecutar: ${error}` });
      }
    });
    postMessage({ type: 'ready' });
  } catch (error) {
    postMessage({ type: 'failed', text: String(error) });
  }
})();
