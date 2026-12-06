// Traduce un pedido con formato de OpenAI (chat completions) a lo que entiende Claude Code:
// un texto de sistema y un mensaje con la conversación.
const MAX_CONVERSACION = 80_000;
const MAX_RESULTADO = 12_000;

export function textoDe(contenido) {
  if (typeof contenido === "string") return contenido;
  if (Array.isArray(contenido)) return contenido.map((parte) => (typeof parte === "string" ? parte : parte?.text ?? "")).join("");
  return contenido == null ? "" : JSON.stringify(contenido);
}

const recortar = (texto, largo) => (texto.length > largo ? `${texto.slice(0, largo)}\n[…recortado]` : texto);

/** Las herramientas del pedido, con la forma que pide MCP. */
export function herramientasDe(tools) {
  return (Array.isArray(tools) ? tools : []).filter((t) => t?.function?.name).map((t) => ({
    name: t.function.name,
    description: String(t.function.description ?? "").slice(0, 4000),
    inputSchema: t.function.parameters && typeof t.function.parameters === "object" ? t.function.parameters : { type: "object", properties: {} },
  }));
}

/** Los resultados de herramientas con los que termina el pedido: [{ id, texto }]. */
export function resultadosFinales(mensajes) {
  const finales = [];
  for (let i = mensajes.length - 1; i >= 0 && mensajes[i].role === "tool"; i--) {
    finales.unshift({ id: mensajes[i].tool_call_id, texto: textoDe(mensajes[i].content) });
  }
  return finales;
}

export function armarPedido(mensajes) {
  const deSistema = (m) => m.role === "system" || m.role === "developer";
  const sistema = mensajes.filter(deSistema).map((m) => textoDe(m.content)).join("\n\n");
  const charla = mensajes.filter((m) => !deSistema(m));
  const ultimo = charla.at(-1);
  if (!ultimo) return { sistema, mensaje: "" };
  if (charla.length === 1 && ultimo.role === "user") return { sistema, mensaje: textoDe(ultimo.content) };

  const nombres = new Map();
  const partes = charla.map((m) => {
    if (m.role === "user") return `[Usuario]\n${textoDe(m.content)}`;
    if (m.role === "assistant") {
      const usos = (m.tool_calls ?? []).map((llamada) => {
        nombres.set(llamada.id, llamada.function?.name);
        return `(usaste la herramienta ${llamada.function?.name} con ${llamada.function?.arguments ?? "{}"})`;
      });
      const texto = [textoDe(m.content), ...usos].filter(Boolean).join("\n");
      return texto ? `[Vos]\n${texto}` : "";
    }
    if (m.role === "tool") return `[Resultado de ${nombres.get(m.tool_call_id) ?? "la herramienta"}]\n${recortar(textoDe(m.content), MAX_RESULTADO)}`;
    return "";
  }).filter(Boolean);
  // Si la charla es muy larga se pierde lo más viejo, nunca lo último.
  let largo = partes.reduce((suma, parte) => suma + parte.length, 0);
  let recortada = false;
  while (partes.length > 2 && largo > MAX_CONVERSACION) { largo -= partes.shift().length; recortada = true; }
  const cierre = ultimo.role === "user"
    ? "Respondé al último mensaje del usuario."
    : "Seguí desde donde quedaste: ya tenés los resultados de las herramientas que pediste.";
  return {
    sistema,
    mensaje: [
      `Esta es la conversación hasta ahora, de lo más viejo a lo más nuevo${recortada ? " (se omitió el principio)" : ""}. ${cierre}`,
      "Las marcas entre corchetes y paréntesis son solo el registro: no las escribas en tu respuesta. Si necesitás una herramienta, llamala de verdad.",
      "",
      partes.join("\n\n"),
    ].join("\n"),
  };
}
