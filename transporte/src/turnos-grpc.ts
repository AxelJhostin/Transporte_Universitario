import path from "node:path";
import * as grpc from "@grpc/grpc-js";
import * as protoLoader from "@grpc/proto-loader";

const TURNOS_GRPC = process.env.TURNOS_GRPC ?? "localhost:50051";
const PLAZO_MS = 2000;

const definicion = protoLoader.loadSync(path.join(__dirname, "../proto/turnos.proto"), {
  keepCase: true,
  defaults: true,
});
const paquete = grpc.loadPackageDefinition(definicion) as any;
const turnos = new paquete.turnos.Turnos(TURNOS_GRPC, grpc.credentials.createInsecure());

interface Ruta {
  ruta: string;
  disponible: number;
}

export function llamar<T>(metodo: string, peticion: object): Promise<T> {
  return new Promise((resolve, reject) => {
    const plazo = new Date(Date.now() + PLAZO_MS);
    turnos[metodo](peticion, { deadline: plazo }, (err: grpc.ServiceError | null, respuesta: T) => {
      if (err) reject(err);
      else resolve(respuesta);
    });
  });
}

const REINTENTABLES = [grpc.status.UNAVAILABLE, grpc.status.DEADLINE_EXCEEDED];
const esperar = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export async function consultarRuta(ruta: string): Promise<Ruta> {
  for (let intento = 1; ; intento++) {
    try {
      return await llamar<Ruta>("ConsultarRuta", { ruta });
    } catch (e) {
      const err = e as grpc.ServiceError;
      if (!REINTENTABLES.includes(err.code) || intento === 3) throw e;
      const tope = 200 * 2 ** (intento - 1);
      const espera = Math.round(tope / 2 + Math.random() * (tope / 2));
      await esperar(espera);
    }
  }
}

const HTTP_DE: Record<number, number> = {
  [grpc.status.NOT_FOUND]: 404,
  [grpc.status.UNAVAILABLE]: 503,
  [grpc.status.DEADLINE_EXCEEDED]: 504,
};

export function aHttp(e: unknown) {
  const err = e as grpc.ServiceError;
  if (typeof err.code !== "number") {
    return { status: 500, cuerpo: { error: "ERROR_INTERNO", motivo: String(e) } };
  }
  return {
    status: HTTP_DE[err.code] ?? 502,
    cuerpo: { error: grpc.status[err.code], motivo: err.details },
  };
}
