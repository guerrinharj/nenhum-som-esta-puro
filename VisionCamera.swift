import Foundation
import AVFoundation
import Vision

// Local fallback for macOS. Only metric estimates are written to stdout.
final class Camera: NSObject, AVCaptureVideoDataOutputSampleBufferDelegate {
    let session = AVCaptureSession()
    let queue = DispatchQueue(label: "nenhum.vision")
    let request = VNDetectHumanHandPoseRequest()
    let width = Double(ProcessInfo.processInfo.environment["WIDTH"] ?? "14") ?? 14
    let length = Double(ProcessInfo.processInfo.environment["LENGTH"] ?? "14") ?? 14
    var last = 0.0
    func run() throws {
        request.maximumHandCount = 2
        guard let device = AVCaptureDevice.default(for: .video) else { fail("Câmera indisponível") }
        let input = try AVCaptureDeviceInput(device: device)
        let output = AVCaptureVideoDataOutput()
        session.sessionPreset = .vga640x480
        output.alwaysDiscardsLateVideoFrames = true
        output.setSampleBufferDelegate(self, queue: queue)
        guard session.canAddInput(input) else { fail("Entrada indisponível") }
        session.addInput(input)
        guard session.canAddOutput(output) else { fail("Saída indisponível") }
        session.addOutput(output)
        session.startRunning()
    }

    func captureOutput(_ output: AVCaptureOutput, didOutput buffer: CMSampleBuffer, from connection: AVCaptureConnection) {
        let timestamp = Date().timeIntervalSince1970 * 1000
        guard timestamp - last >= 55 else { return }
        last = timestamp
        do {
            let handler = VNImageRequestHandler(cmSampleBuffer: buffer, orientation: .up)
            try handler.perform([request])
            var people = [[String: Any]]()
            for observation in request.results ?? [] {
                let points = try observation.recognizedPoints(.all)
                guard let palm = points[.middleMCP], let index = points[.indexMCP],
                      let little = points[.littleMCP], palm.confidence > 0.3 else { continue }
                let span = hypot(index.location.x - little.location.x, index.location.y - little.location.y)
                let reach = min(1.0, max(0.0, (span - 0.055) / 0.19))
                let x = (0.5 - palm.location.x) * width
                let y = palm.location.y * 3.5
                let z = (0.5 - reach) * length
                let side = observation.chirality == .left ? "leftHand" : "rightHand"
                let joints = [side: [x,y,z,Double(palm.confidence)]]
                people.append(["joints": joints])
            }
            let frame: [String: Any] = ["people": people, "timestamp": timestamp, "camera": "0"]
            var data = try JSONSerialization.data(withJSONObject: frame)
            data.append(10)
            FileHandle.standardOutput.write(data)
        } catch { fputs("Falha de leitura da pose\n", stderr) }
    }
}
func fail(_ text: String) -> Never {
    fputs(text + "\n", stderr)
    exit(1)
}
let camera = Camera()
AVCaptureDevice.requestAccess(for: .video) { allowed in
    guard allowed else { fail("Permita o uso da câmera pelo terminal") }
    do { try camera.run() } catch { fail(error.localizedDescription) }
}
dispatchMain()
