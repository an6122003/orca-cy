// Draws Orca's icon with a small cyan "Cy" badge in the empty bottom-right corner.
// Usage: swift cy-badge.swift <in-1024.png> <out-1024.png>
import AppKit

let args = CommandLine.arguments
guard args.count == 3, let source = NSImage(contentsOfFile: args[1]) else {
  FileHandle.standardError.write("usage: cy-badge.swift in.png out.png\n".data(using: .utf8)!)
  exit(1)
}

guard let input = NSBitmapImageRep(data: try Data(contentsOf: URL(fileURLWithPath: args[1]))) else { exit(1) }
let size = input.pixelsWide
func opaque(_ x: Int, _ y: Int) -> Bool { (input.colorAt(x: x, y: y)?.alphaComponent ?? 0) > 0.8 }
let mid = size / 2
let left = (0..<size).first { opaque($0, mid) } ?? 0
let right = (0..<size).last { opaque($0, mid) } ?? size - 1
let top = (0..<size).first { opaque(mid, $0) } ?? 0
let bottom = (0..<size).last { opaque(mid, $0) } ?? size - 1
let tileW = CGFloat(right - left + 1), tileH = CGFloat(bottom - top + 1)
let s = tileW / 824
// AppKit's origin is bottom-left, so the tile's bottom edge is size - 1 - bottom.
let tileX = CGFloat(left), tileY = CGFloat(size - 1 - bottom)
print("size \(size) tile x\(left)-\(right) y\(top)-\(bottom) scale \(s)")
guard let rep = NSBitmapImageRep(
  bitmapDataPlanes: nil, pixelsWide: size, pixelsHigh: size, bitsPerSample: 8,
  samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB,
  bytesPerRow: 0, bitsPerPixel: 0)
else { exit(1) }
rep.size = NSSize(width: size, height: size)

NSGraphicsContext.saveGraphicsState()
let context = NSGraphicsContext(bitmapImageRep: rep)!
NSGraphicsContext.current = context
context.imageInterpolation = .high
let cg = context.cgContext

source.draw(in: NSRect(x: 0, y: 0, width: size, height: size))

// AppKit's origin is bottom-left: this pill sits low and right, inside the rounded square.
let pill = NSRect(x: tileX + 496 * s, y: tileY + 68 * tileH / 824, width: 272 * s, height: 152 * tileH / 824)
let radius = pill.height / 2
let pillPath = NSBezierPath(roundedRect: pill, xRadius: radius, yRadius: radius)

// Soft shadow so the badge reads as a raised piece, like the glossy strokes.
cg.saveGState()
cg.setShadow(offset: CGSize(width: 0, height: -6 * s), blur: 18 * s,
             color: NSColor.black.withAlphaComponent(0.65).cgColor)
NSColor(srgbRed: 0.03, green: 0.57, blue: 0.70, alpha: 1).setFill()
pillPath.fill()
cg.restoreGState()

// Cyan body, lighter at the top.
let body = NSGradient(colors: [
  NSColor(srgbRed: 0.20, green: 0.85, blue: 0.95, alpha: 1),
  NSColor(srgbRed: 0.03, green: 0.60, blue: 0.75, alpha: 1),
  NSColor(srgbRed: 0.02, green: 0.42, blue: 0.56, alpha: 1)
], atLocations: [0, 0.55, 1], colorSpace: .sRGB)!
body.draw(in: pillPath, angle: -90)

// Gloss on the upper half.
cg.saveGState()
pillPath.addClip()
let glossRect = NSRect(x: pill.minX + 10 * s, y: pill.midY + 4 * s, width: pill.width - 20 * s, height: pill.height / 2 - 12 * s)
let gloss = NSBezierPath(roundedRect: glossRect, xRadius: glossRect.height / 2, yRadius: glossRect.height / 2)
NSGradient(colors: [NSColor.white.withAlphaComponent(0.42), NSColor.white.withAlphaComponent(0.04)])!
  .draw(in: gloss, angle: -90)
cg.restoreGState()

// Thin rim.
NSColor.white.withAlphaComponent(0.35).setStroke()
let rim = NSBezierPath(roundedRect: pill.insetBy(dx: 2 * s, dy: 2 * s), xRadius: radius - 2 * s, yRadius: radius - 2 * s)
rim.lineWidth = max(1, 3 * s)
rim.stroke()

// "Cy" in heavy rounded type.
var font = NSFont.systemFont(ofSize: 112 * s, weight: .heavy)
if let rounded = font.fontDescriptor.withDesign(.rounded), let roundedFont = NSFont(descriptor: rounded, size: 112 * s) {
  font = roundedFont
}
let shadow = NSShadow()
shadow.shadowColor = NSColor.black.withAlphaComponent(0.35)
shadow.shadowOffset = NSSize(width: 0, height: -3 * s)
shadow.shadowBlurRadius = 6 * s
let text = NSAttributedString(string: "Cy", attributes: [
  .font: font, .foregroundColor: NSColor.white, .shadow: shadow, .kern: -2 * s
])
let textSize = text.size()
text.draw(at: NSPoint(x: pill.midX - textSize.width / 2, y: pill.midY - textSize.height / 2 + 2 * s))

NSGraphicsContext.restoreGraphicsState()
guard let png = rep.representation(using: .png, properties: [:]) else { exit(1) }
try png.write(to: URL(fileURLWithPath: args[2]))
print("wrote \(args[2])")
