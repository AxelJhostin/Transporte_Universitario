import path from "node:path";
import * as grpc from "@grpc/grpc-js";
import * as protoLoader from "@grpc/proto-loader";

const GRPC_PORT = Number(process.env.GRPC_PORT ?? 50051);

const definicion = protoLoader.loadSync(path.join(__dirname, "../proto/turnos.proto"), {
  keepCase: true,
  defaults: true,
});
const paquete = grpc.loadPackageDefinition(definicion) as any;

interface SolicitudRuta {
  ruta: string;
}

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

const esperar = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export function iniciarGrpc(rutas: Map<string, number>, retardoMs: number) {
  const reservasHechas = new Map<string, {solicitud: SolicitudReserva; reserva: Reserva}>();

  async function consultarRuta(
    call: grpc.ServerUnaryCall<SolicitudRuta, Ruta>,
    callback: grpc.sendUnaryData<Ruta>,
  ) {
    if (retardoMs > 0) await esperar(retardoMs);
    const ruta = call.request.ruta;
    const disponible = rutas.get(ruta);
    if (disponible === undefined) {
      callback({ code: grpc.status.NOT_FOUND, details: "Ruta no encontrada " + ruta });
      return;
    }
    callback(null, { ruta, disponible });
  }

  async function reservar(
    call: grpc.ServerUnaryCall<SolicitudReserva, Reserva>,
    callback: grpc.sendUnaryData<Reserva>,
  ) {
    if (retardoMs > 0) await esperar(retardoMs);
    const {ruta, cantidad, clave, estudiante} = call.request;
    const previa = reservasHechas.get(clave);

    if (previa) {
      if (previa.solicitud.ruta !== ruta || previa.solicitud.cantidad !== cantidad ||
          previa.solicitud.estudiante !== estudiante) {
        callback({code: grpc.status.ALREADY_EXISTS, details: "La clave ya se usó con otros datos"});
        return;
      }
      callback(null, previa.reserva);
      return;
    }

    if (!ruta || !clave || !estudiante || !Number.isInteger(cantidad) || cantidad <= 0) {
      callback({code: grpc.status.INVALID_ARGUMENT, details: "Se requieren ruta, clave, estudiante y cantidad entera mayor que 0"});
      return;
    }
    const disponible = rutas.get(ruta);
    if (disponible === undefined) {
      callback({code: grpc.status.NOT_FOUND, details: "Ruta no encontrada " + ruta});
      return;
    }
    if (disponible < cantidad) {
      callback({code: grpc.status.FAILED_PRECONDITION, details: "Asientos insuficientes, disponible: " + disponible});
      return;
    }

    const reserva = {ruta, reservado: cantidad, restante: disponible - cantidad};
    rutas.set(ruta, reserva.restante);
    reservasHechas.set(clave, {solicitud: {ruta, cantidad, clave, estudiante}, reserva});
    callback(null, reserva);
  }

  const servidor = new grpc.Server();
  servidor.addService(paquete.turnos.Turnos.service, {
    ConsultarRuta: consultarRuta,
    Reservar: reservar,
  });
  servidor.bindAsync(`0.0.0.0:${GRPC_PORT}`, grpc.ServerCredentials.createInsecure(), (err) => {
    if (err) throw err;
    console.log("gRPC de turnos escuchando en el puerto: " + GRPC_PORT);
  });
}
