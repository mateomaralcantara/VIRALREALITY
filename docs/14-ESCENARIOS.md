# Escenarios

Los seis lugares son imágenes renderizadas en 3D, cada una de día y de noche. El juego funde una con otra según la hora de la ciudad.

- **Origen:** `herramientas/escenarios.py` modela los lugares con Blender. No usa fotos, texturas ni modelos de terceros, y no cuesta nada por imagen.
- **Resultado:** `cliente/publico/assets/escenarios/LUGAR-dia.webp` y `LUGAR-noche.webp`, de 1760 × 1100.

## Volver a generarlos

Hace falta Python 3.13. En un ordenador de cuatro núcleos cada imagen tarda unos minutos.

```bash
pip install bpy pillow numpy
```

```bash
python herramientas/escenarios.py salida --lugar cafe --luz noche --ancho 1760 --muestras 72
```

El resultado es un PNG: hay que convertirlo a WebP antes de copiarlo. Para probar un cambio basta `--ancho 720 --muestras 16`.

## Usar fotos u otras imágenes

Para que las personas no parezcan pegadas, la imagen debe cumplir lo mismo que la cámara de los renders:

1. Proporción 16:10 y horizonte a media altura, visto desde los ojos de una persona de pie (1,55 m).
2. Objetivo de 35 mm. El suelo libre debe ocupar el tercio inferior, sin muebles a menos de ocho metros en el centro.
3. Una versión de día y otra de noche con el mismo encuadre.
4. Derechos de uso comprobados y ninguna persona reconocible.

Las medidas están en `cliente/ciudad.ts`, junto con la luz que recibe la gente en cada lugar. El navegador guarda los archivos un año: si cambia una imagen, cambia también el nombre de la carpeta.
