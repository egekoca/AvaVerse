/**
 * NFT Deploy Controller
 * Handles IPFS uploads via Pinata (server-side to avoid CORS)
 * Uses v1 pinning API so files are PUBLIC on IPFS by default
 */

const PINATA_PIN_FILE_URL = 'https://api.pinata.cloud/pinning/pinFileToIPFS';
const PINATA_PIN_JSON_URL = 'https://api.pinata.cloud/pinning/pinJSONToIPFS';

export class NFTDeployController {
  /**
   * Upload image file to Pinata IPFS (public)
   * POST /api/nft-deploy/upload-image
   * Body: multipart/form-data with 'file' field
   */
  static async uploadImage(req, res) {
    try {
      const jwt = process.env.PINATA_JWT;
      if (!jwt) {
        return res.status(500).json({ error: 'Pinata JWT not configured on server' });
      }

      if (!req.file) {
        return res.status(400).json({ error: 'No file uploaded' });
      }

      // Validate file type
      const allowedTypes = ['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/svg+xml', 'image/avif'];
      if (!allowedTypes.includes(req.file.mimetype)) {
        return res.status(400).json({ error: 'Invalid file type. Accepted: PNG, JPEG, GIF, WebP, SVG, AVIF' });
      }

      // Validate file size (10MB max)
      if (req.file.size > 10 * 1024 * 1024) {
        return res.status(400).json({ error: 'File too large. Maximum 10MB allowed.' });
      }

      // Create FormData for Pinata v1 pinning API (public by default)
      const blob = new Blob([req.file.buffer], { type: req.file.mimetype });
      const fileName = req.file.originalname || `somiverse-nft-${Date.now()}`;
      const formData = new FormData();
      formData.append('file', blob, fileName);

      // Add pinata metadata
      const pinataMetadata = JSON.stringify({
        name: `somiverse-nft-${Date.now()}`,
        keyvalues: { platform: 'SomiVerse', type: 'nft-image' }
      });
      formData.append('pinataMetadata', pinataMetadata);

      const response = await fetch(PINATA_PIN_FILE_URL, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${jwt}`
        },
        body: formData
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        console.error('Pinata upload error:', response.status, errorData);
        return res.status(response.status).json({ 
          error: errorData.error?.reason || errorData.error?.details || errorData.error || `Pinata upload failed (${response.status})` 
        });
      }

      const data = await response.json();
      const cid = data.IpfsHash;
      
      res.json({ 
        success: true, 
        cid,
        ipfsUri: `ipfs://${cid}`,
        gatewayUrl: `https://gateway.pinata.cloud/ipfs/${cid}`
      });
    } catch (error) {
      console.error('Image upload error:', error);
      res.status(500).json({ error: error.message || 'Failed to upload image' });
    }
  }

  /**
   * Upload metadata JSON to Pinata IPFS (public)
   * POST /api/nft-deploy/upload-metadata
   * Body: { name, description, image, editionType, maxSupply, mintPrice }
   */
  static async uploadMetadata(req, res) {
    try {
      const jwt = process.env.PINATA_JWT;
      if (!jwt) {
        return res.status(500).json({ error: 'Pinata JWT not configured on server' });
      }

      const { name, description, image, editionType, maxSupply, mintPrice } = req.body;

      if (!name || !image) {
        return res.status(400).json({ error: 'name and image are required' });
      }

      // Validate edition parameters
      const eType = typeof editionType === 'number' ? editionType : 0;
      if (eType < 0 || eType > 2) {
        return res.status(400).json({ error: 'editionType must be 0 (Single), 1 (Limited), or 2 (Open)' });
      }
      if (eType === 1 && (!maxSupply || maxSupply < 2)) {
        return res.status(400).json({ error: 'Limited edition requires maxSupply >= 2' });
      }
      const price = typeof mintPrice === 'number' ? mintPrice : 0;
      if (price < 0) {
        return res.status(400).json({ error: 'mintPrice cannot be negative' });
      }

      // Build edition label
      let editionLabel;
      if (eType === 0) {
        editionLabel = '1/1';
      } else if (eType === 1) {
        editionLabel = `Limited (${maxSupply})`;
      } else {
        editionLabel = 'Open Edition';
      }

      // Build price label
      const priceLabel = price > 0 ? `${price} SOMI` : 'Free';

      // Build ERC-721 metadata
      const metadata = {
        name,
        description: description || '',
        image,
        attributes: [
          { trait_type: 'Edition', value: editionLabel },
          { trait_type: 'Mint Price', value: priceLabel },
          { trait_type: 'Platform', value: 'SomiVerse' },
          { trait_type: 'Network', value: 'Somnia' }
        ]
      };

      // Use pinJSONToIPFS endpoint - simpler, public by default
      const response = await fetch(PINATA_PIN_JSON_URL, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${jwt}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          pinataContent: metadata,
          pinataMetadata: {
            name: `${name}-metadata`,
            keyvalues: { platform: 'SomiVerse', type: 'nft-metadata' }
          }
        })
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        console.error('Pinata metadata upload error:', response.status, errorData);
        return res.status(response.status).json({ 
          error: errorData.error?.reason || errorData.error?.details || errorData.error || `Metadata upload failed (${response.status})` 
        });
      }

      const data = await response.json();
      const cid = data.IpfsHash;

      res.json({ 
        success: true, 
        cid,
        ipfsUri: `ipfs://${cid}`,
        gatewayUrl: `https://gateway.pinata.cloud/ipfs/${cid}`
      });
    } catch (error) {
      console.error('Metadata upload error:', error);
      res.status(500).json({ error: error.message || 'Failed to upload metadata' });
    }
  }
}
