# ONNX models

## u2netp.onnx

- Source: [rembg v0.0.0 release](https://github.com/danielgatis/rembg/releases/tag/v0.0.0) (`u2netp.onnx`)
- Upstream model: [U²-Net](https://github.com/xuebinqin/U-2-Net) (Apache-2.0; owner confirmation in [issue #208](https://github.com/xuebinqin/U-2-Net/issues/208))
- Size: ~4.57 MiB
- SHA-256: `309c8469258dda742793dce0ebea8e6dd393174f89934733ecc8b14c76f4ddd8`
- Used by: MCP `retile_gif` optional `removeBackground` (PAT-489)

The binary is **not** committed. The server downloads it on first use (or during the Docker image build) and verifies the checksum. Override with `U2NETP_MODEL_PATH`.
