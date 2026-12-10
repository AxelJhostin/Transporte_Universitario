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

const esperar = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export function iniciarGrpc(rutas: Map<string, number>, retardoMs: number) {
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

  const servidor = new grpc.Server();
  servidor.addService(paquete.turnos.Turnos.service, {
    ConsultarRuta: consultarRuta,
  });
  servidor.bindAsync(`0.0.0.0:${GRPC_PORT}`, grpc.ServerCredentials.createInsecure(), (err) => {
    if (err) throw err;
    console.log("gRPC de turnos escuchando en el puerto: " + GRPC_PORT);
  });
}
