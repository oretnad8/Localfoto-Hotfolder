import { NextRequest, NextResponse } from 'next/server';
import sharp from 'sharp';
import { EditParams } from '@/app/types';

export async function POST(request: NextRequest) {
    try {
        const formData = await request.formData();
        const file = formData.get('file') as File;
        const paramsJson = formData.get('params') as string;

        if (!file || !paramsJson) {
            return NextResponse.json({ success: false, error: 'Datos incompletos' }, { status: 400 });
        }

        const params: EditParams = JSON.parse(paramsJson);
        const arrayBuffer = await file.arrayBuffer();
        const buffer = Buffer.from(arrayBuffer);

        let pipeline = sharp(buffer);

        // 1. Rotate
        if (params.rotation) {
            pipeline = pipeline.rotate(params.rotation);
        }

        // 2. Adjustments (Brightness, Saturation, Contrast)
        const brightness = params.brightness || 1;
        const saturation = params.saturation || 1;
        const contrast = params.contrast || 1;

        pipeline = pipeline.modulate({
            brightness: brightness,
            saturation: saturation,
        });

        if (contrast !== 1) {
            const slope = contrast;
            const intercept = 128 * (1 - contrast);
            pipeline = pipeline.linear(slope, intercept);
        }

        // 3. Crop / Resize / Fit
        if (params.fit === 'contain' && params.aspectRatio) {
            const tempBuffer = await pipeline.toBuffer();
            const tempImage = sharp(tempBuffer);
            const metadata = await tempImage.metadata();

            if (metadata.width && metadata.height) {
                let targetWidth = metadata.width;
                let targetHeight = metadata.height;

                if (targetWidth / targetHeight > params.aspectRatio) {
                    targetHeight = Math.round(targetWidth / params.aspectRatio);
                } else {
                    targetWidth = Math.round(targetHeight * params.aspectRatio);
                }

                pipeline = tempImage.resize({
                    width: targetWidth,
                    height: targetHeight,
                    fit: 'contain',
                    background: { r: 255, g: 255, b: 255, alpha: 1 }
                });
            }
        } else if (params.crop) {
            pipeline = pipeline.extract({
                left: Math.round(params.crop.x),
                top: Math.round(params.crop.y),
                width: Math.round(params.crop.width),
                height: Math.round(params.crop.height)
            });
        }

        if (params.resize) {
            pipeline = pipeline.resize({
                width: params.resize.width,
                height: params.resize.height,
                fit: 'inside',
                withoutEnlargement: true
            });
        }

        const processedBuffer = await pipeline
            .jpeg({ quality: 90 })
            .toBuffer();

        const base64 = `data:image/jpeg;base64,${processedBuffer.toString('base64')}`;

        return NextResponse.json({ success: true, data: base64 });

    } catch (error: any) {
        console.error('Error processing image:', error);
        return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
}
