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

interface SolicitudReserva {
  ruta: string;
  cantidad: number;
  clave: string;
  estudiante: string;
}

interface Reserva {
  ruta: string;
  reservado: number;
  restante: number;
}
//esta funcion sirve para llamar a un metodo del servicio de turnos
export function llamar<T>(metodo: string, peticion: object): Promise<T> {
  return new Promise((resolve, reject) => {
    const plazo = new Date(Date.now() + PLAZO_MS);
    // este sirve para que el compilador no se quede sin respuesta
    turnos[metodo](peticion, { deadline: plazo }, (err: grpc.ServiceError | null, respuesta: T) => {
      if (err) reject(err);
      else resolve(respuesta);
    });
  });
}

const REINTENTABLES = [grpc.status.UNAVAILABLE, grpc.status.DEADLINE_EXCEEDED];
const esperar = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
// La consulta y la reserva comparten el máximo de 3 intentos.
export async function llamarConReintento<T>(metodo: string, peticion: object): Promise<T> {
  for (let intento = 1; ; intento++) {
    try {
      return await llamar<T>(metodo, peticion);
    } catch (e) {
      const err = e as grpc.ServiceError;
      if (!REINTENTABLES.includes(err.code) || intento === 3) throw e;
      const tope = 200 * 2 ** (intento - 1);
      const espera = Math.round(tope / 2 + Math.random() * (tope / 2));
      await esperar(espera);
    }
  }
}

export function consultarRuta(ruta: string): Promise<Ruta> {
  return llamarConReintento<Ruta>("ConsultarRuta", { ruta });
}

export function reservarAsientos(solicitud: SolicitudReserva): Promise<Reserva> {
  return llamarConReintento<Reserva>("Reservar", solicitud);
}

const HTTP_DE: Record<number, number> = {
  [grpc.status.INVALID_ARGUMENT]: 400,
  [grpc.status.ALREADY_EXISTS]: 422,
  [grpc.status.NOT_FOUND]: 404,
  [grpc.status.UNAVAILABLE]: 503,
  [grpc.status.DEADLINE_EXCEEDED]: 504,
  [grpc.status.FAILED_PRECONDITION]: 409,
};

export function aHttp(e: unknown) {
  const err = e as grpc.ServiceError;
  if (typeof err.code !== "number") {
    return { status: 500, cuerpo: { error: "ERROR_INTERNO", motivo: String(e) } };
  }
  return {
    status: HTTP_DE[err.code] ?? 502,
    cuerpo: {
      error: err.code === grpc.status.INVALID_ARGUMENT ? "DATOS_INVALIDOS" : grpc.status[err.code],
      motivo: err.details,
    },
  };
}
