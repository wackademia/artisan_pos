import { useState, useRef, useEffect } from "react";
import QRCode from "qrcode";
import { Html5QrcodeScanner } from "html5-qrcode";

interface QRCodeManagerProps {
  onQRScanned?: (data: string) => void;
  productData?: {
    productId: string;
    name: string;
    price: number;
    sku?: string;
  };
}

export default function QRCodeManager({ onQRScanned, productData }: QRCodeManagerProps) {
  const [qrCodeUrl, setQrCodeUrl] = useState<string>("");
  const [showScanner, setShowScanner] = useState(false);
  const [scanResult, setScanResult] = useState<string>("");
  const scannerRef = useRef<Html5QrcodeScanner | null>(null);
  const scannerElementRef = useRef<HTMLDivElement>(null);

  // Generate QR Code
  const generateQRCode = async () => {
    if (!productData) return;

    const qrData = JSON.stringify({
      productId: productData.productId,
      name: productData.name,
      price: productData.price,
      sku: productData.sku || `SKU-${productData.productId}`,
      type: "product",
      timestamp: Date.now()
    });

    try {
      const url = await QRCode.toDataURL(qrData, {
        width: 256,
        margin: 2,
        color: {
          dark: '#000000',
          light: '#FFFFFF'
        }
      });
      setQrCodeUrl(url);
    } catch (error) {
      console.error('Error generating QR code:', error);
    }
  };

  // Initialize QR Scanner
  const initializeScanner = () => {
    if (scannerElementRef.current && !scannerRef.current) {
      const scanner = new Html5QrcodeScanner(
        "qr-scanner",
        {
          fps: 10,
          qrbox: { width: 250, height: 250 },
          aspectRatio: 1.0
        },
        false
      );

      scanner.render(
        (decodedText) => {
          setScanResult(decodedText);
          if (onQRScanned) {
            onQRScanned(decodedText);
          }
          stopScanner();
        },
        (error) => {
          // Handle scan errors silently
          console.warn('QR scan error:', error);
        }
      );

      scannerRef.current = scanner;
    }
  };

  // Stop QR Scanner
  const stopScanner = () => {
    if (scannerRef.current) {
      scannerRef.current.clear();
      scannerRef.current = null;
    }
    setShowScanner(false);
  };

  // Start scanning
  const startScanning = () => {
    setShowScanner(true);
    setScanResult("");
  };

  // Initialize scanner when showScanner becomes true
  useEffect(() => {
    if (showScanner) {
      // Small delay to ensure DOM element is rendered
      setTimeout(() => {
        initializeScanner();
      }, 100);
    }

    return () => {
      if (scannerRef.current) {
        scannerRef.current.clear();
        scannerRef.current = null;
      }
    };
  }, [showScanner]);

  // Download QR Code
  const downloadQRCode = () => {
    if (!qrCodeUrl || !productData) return;

    const link = document.createElement('a');
    link.download = `qr-${productData.sku || productData.productId}.png`;
    link.href = qrCodeUrl;
    link.click();
  };

  // Copy QR Data to clipboard
  const copyQRData = async () => {
    if (!productData) return;

    const qrData = JSON.stringify({
      productId: productData.productId,
      name: productData.name,
      price: productData.price,
      sku: productData.sku || `SKU-${productData.productId}`,
      type: "product",
      timestamp: Date.now()
    });

    try {
      await navigator.clipboard.writeText(qrData);
      alert('QR code data copied to clipboard!');
    } catch (error) {
      console.error('Failed to copy to clipboard:', error);
    }
  };

  return (
    <div className="space-y-4">
      {/* QR Code Generation Section */}
      {productData && (
        <div className="bg-white p-4 rounded-lg border border-gray-200">
          <h3 className="text-lg font-semibold mb-3">Generate QR Code</h3>
          <div className="space-y-3">
            <div className="text-sm text-gray-600">
              <p><strong>Product:</strong> {productData.name}</p>
              <p><strong>Price:</strong> ${productData.price}</p>
              <p><strong>SKU:</strong> {productData.sku || `SKU-${productData.productId}`}</p>
            </div>
            
            <div className="flex gap-2">
              <button
                onClick={generateQRCode}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
              >
                Generate QR Code
              </button>
              {qrCodeUrl && (
                <>
                  <button
                    onClick={downloadQRCode}
                    className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700"
                  >
                    Download
                  </button>
                  <button
                    onClick={copyQRData}
                    className="px-4 py-2 bg-gray-600 text-white rounded-lg hover:bg-gray-700"
                  >
                    Copy Data
                  </button>
                </>
              )}
            </div>
            
            {qrCodeUrl && (
              <div className="flex justify-center">
                <img 
                  src={qrCodeUrl} 
                  alt="Product QR Code" 
                  className="border border-gray-300 rounded-lg"
                />
              </div>
            )}
          </div>
        </div>
      )}

      {/* QR Code Scanning Section */}
      <div className="bg-white p-4 rounded-lg border border-gray-200">
        <h3 className="text-lg font-semibold mb-3">Scan QR Code</h3>
        
        {!showScanner ? (
          <div className="space-y-3">
            <p className="text-sm text-gray-600">
              Scan a product QR code to add it to your cart or update inventory.
            </p>
            <button
              onClick={startScanning}
              className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700"
            >
              Start Camera Scanner
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex justify-between items-center">
              <p className="text-sm text-gray-600">Position QR code in the camera view</p>
              <button
                onClick={stopScanner}
                className="px-3 py-1 bg-red-600 text-white text-sm rounded hover:bg-red-700"
              >
                Stop Scanner
              </button>
            </div>
            <div 
              id="qr-scanner" 
              ref={scannerElementRef}
              className="w-full max-w-md mx-auto"
            ></div>
          </div>
        )}
        
        {scanResult && (
          <div className="mt-4 p-3 bg-green-50 border border-green-200 rounded-lg">
            <h4 className="font-semibold text-green-800 mb-2">Scan Result:</h4>
            <pre className="text-sm text-green-700 whitespace-pre-wrap break-all">
              {scanResult}
            </pre>
          </div>
        )}
      </div>

      {/* Manual QR Input Section */}
      <div className="bg-white p-4 rounded-lg border border-gray-200">
        <h3 className="text-lg font-semibold mb-3">Manual QR Input</h3>
        <div className="space-y-3">
          <p className="text-sm text-gray-600">
            Paste QR code data manually if camera scanning is not available.
          </p>
          <textarea
            placeholder="Paste QR code data here..."
            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            rows={4}
            onChange={(e) => {
              const value = e.target.value.trim();
              if (value && onQRScanned) {
                try {
                  // Validate JSON format
                  JSON.parse(value);
                  setScanResult(value);
                } catch {
                  // Invalid JSON, but still set as scan result
                  setScanResult(value);
                }
              }
            }}
          />
          {scanResult && (
            <button
              onClick={() => onQRScanned && onQRScanned(scanResult)}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
            >
              Process QR Data
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// QR Code Display Component for simple display
export function QRCodeDisplay({ data, size = 200 }: { data: string; size?: number }) {
  const [qrCodeUrl, setQrCodeUrl] = useState<string>("");

  useEffect(() => {
    const generateQR = async () => {
      try {
        const url = await QRCode.toDataURL(data, {
          width: size,
          margin: 2,
          color: {
            dark: '#000000',
            light: '#FFFFFF'
          }
        });
        setQrCodeUrl(url);
      } catch (error) {
        console.error('Error generating QR code:', error);
      }
    };

    if (data) {
      generateQR();
    }
  }, [data, size]);

  if (!qrCodeUrl) {
    return (
      <div 
        className="flex items-center justify-center bg-gray-100 border border-gray-300 rounded-lg"
        style={{ width: size, height: size }}
      >
        <span className="text-gray-500 text-sm">Generating QR...</span>
      </div>
    );
  }

  return (
    <img 
      src={qrCodeUrl} 
      alt="QR Code" 
      className="border border-gray-300 rounded-lg"
      style={{ width: size, height: size }}
    />
  );
}