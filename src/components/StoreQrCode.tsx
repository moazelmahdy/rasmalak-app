import React, { useMemo } from 'react';
import { Image, Platform, StyleSheet, Text, View } from 'react-native';
import QRCode from 'qrcode';
import Svg, { Rect } from 'react-native-svg';
import { COLORS } from '@/config/theme';
import { normalizeWhatsAppPhone } from '@/services/whatsapp';
import type { StoreSettings } from '@/types/models';

export function resolveStoreQrValue(settings: Pick<StoreSettings, 'storeLink' | 'phone' | 'currency'>): string {
  const link = settings.storeLink?.trim();
  if (link) {
    if (/^https?:\/\//i.test(link)) return link;
    return `https://${link}`;
  }
  const phone = normalizeWhatsAppPhone(settings.phone ?? '', settings.currency);
  if (phone) {
    return `https://wa.me/${phone}`;
  }
  return 'https://rasmalak.app';
}

interface QrMatrix {
  size: number;
  data: ArrayLike<number>;
}

function createQrMatrix(value: string): QrMatrix | null {
  try {
    const qr = QRCode.create(value || 'https://rasmalak.app', {
      errorCorrectionLevel: 'M',
    });
    return {
      size: qr.modules.size,
      data: qr.modules.data,
    };
  } catch {
    return null;
  }
}

/**
 * Generates a standalone inline SVG QR string for embedding directly into PDF HTML receipts.
 */
export function buildQrSvgString(value: string, pixelSize = 84): string {
  const matrix = createQrMatrix(value);
  if (!matrix) return '';

  const quietZone = 2;
  const viewSize = matrix.size + quietZone * 2;
  const rects: string[] = [];

  for (let row = 0; row < matrix.size; row += 1) {
    for (let col = 0; col < matrix.size; col += 1) {
      if (matrix.data[row * matrix.size + col]) {
        rects.push(`<rect x="${col + quietZone}" y="${row + quietZone}" width="1" height="1" fill="#0F172A"/>`);
      }
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${pixelSize}" height="${pixelSize}" viewBox="0 0 ${viewSize} ${viewSize}" shape-rendering="crispEdges"><rect width="${viewSize}" height="${viewSize}" fill="#FFFFFF"/>${rects.join('')}</svg>`;
}

interface StoreQrCodeProps {
  value: string;
  imageUri?: string | null;
  size?: number;
  label?: string;
}

export function StoreQrCode({ value, imageUri, size = 76, label }: StoreQrCodeProps) {
  const matrix = useMemo(
    () => (imageUri ? null : createQrMatrix(value)),
    [value, imageUri]
  );

  if (!imageUri && !matrix) return null;

  const quietZone = 2;
  const viewSize = matrix ? matrix.size + quietZone * 2 : 25;
  const rects: React.ReactElement[] = [];

  if (matrix) {
    for (let row = 0; row < matrix.size; row += 1) {
      for (let col = 0; col < matrix.size; col += 1) {
        if (matrix.data[row * matrix.size + col]) {
          rects.push(
            <Rect
              key={`${row}-${col}`}
              x={col + quietZone}
              y={row + quietZone}
              width={1}
              height={1}
              fill={COLORS.text}
            />
          );
        }
      }
    }
  }

  return (
    <View style={styles.container}>
      <View style={styles.frame}>
        {imageUri ? (
          <Image
            source={{ uri: imageUri }}
            style={{ width: size, height: size, borderRadius: 4 }}
            resizeMode="contain"
          />
        ) : (
          <Svg
            width={size}
            height={size}
            viewBox={`0 0 ${viewSize} ${viewSize}`}
          >
            <Rect x={0} y={0} width={viewSize} height={viewSize} fill="#FFFFFF" />
            {rects}
          </Svg>
        )}
      </View>
      {label ? (
        <Text style={[styles.label, Platform.OS === 'ios' && { letterSpacing: 0 }]} numberOfLines={2}>
          {label}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    gap: 4,
    maxWidth: 108,
  },
  frame: {
    padding: 4,
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  label: {
    fontSize: 10,
    color: COLORS.textMuted,
    fontWeight: '600',
    textAlign: 'center',
  },
});
