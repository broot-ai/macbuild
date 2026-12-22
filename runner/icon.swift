import AppKit
// icon.swift <выход.png> <буква> [картинка]
let args = CommandLine.arguments
let size = 1024
let context = CGContext(data: nil, width: size, height: size, bitsPerComponent: 8, bytesPerRow: 0,
                        space: CGColorSpace(name: CGColorSpace.sRGB)!,
                        bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)!
let full = CGRect(x: 0, y: 0, width: size, height: size)
NSGraphicsContext.current = NSGraphicsContext(cgContext: context, flipped: false)
if args.count > 3, let image = NSImage(contentsOfFile: args[3]) {
    context.setFillColor(CGColor(red: 1, green: 1, blue: 1, alpha: 1))
    context.fill(full)
    image.draw(in: full)
} else {
    context.setFillColor(CGColor(red: 0.04, green: 0.36, blue: 0.30, alpha: 1))
    context.fill(full)
    let text = NSAttributedString(string: args[2], attributes: [
        .font: NSFont.systemFont(ofSize: 600, weight: .bold), .foregroundColor: NSColor.white])
    let box = text.size()
    text.draw(at: NSPoint(x: (1024 - box.width) / 2, y: (1024 - box.height) / 2))
}
let png = NSBitmapImageRep(cgImage: context.makeImage()!).representation(using: .png, properties: [:])!
try png.write(to: URL(fileURLWithPath: args[1]))
