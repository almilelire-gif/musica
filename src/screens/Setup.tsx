/** Se muestra si la web se compiló sin la clave de la API de YouTube. */
export function Setup() {
  return (
    <div className="page setup">
      <h1 className="page__title">Falta un paso</h1>
      <p>
        Musica usa la API oficial de YouTube y necesita una <strong>clave de API</strong> (gratuita). Sin ella no se pueden cargar canciones.
      </p>
      <p>
        Quien administra la web debe crearla en Google Cloud y guardarla en GitHub como secreto <code>YOUTUBE_API_KEY</code>. Los pasos están en el
        archivo <code>docs/youtube-api-key.md</code> del repositorio.
      </p>
    </div>
  );
}
