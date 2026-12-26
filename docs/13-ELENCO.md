# Elenco

El juego usa cuarenta apariencias realistas. Las aportó la persona propietaria del proyecto y, según la nota que acompañaba al archivo, son **personas ficticias generadas con IA** para una serie policial original. No retratan a nadie.

- **Catálogo:** `motores/elenco.ts`. Nombre, edad, papel, profesión sugerida, calzado y ropa.
- **Imágenes:** `cliente/publico/assets/elenco/`. `P001.webp` es la figura recortada, de 440 píxeles de alto; `P001-cara.webp`, la cara, de 144.

## Reglas

1. **La ropa y el calzado son pistas.** El catálogo describe lo que se ve en la foto. Si se cambia una imagen, hay que revisar su `calzado` y su `fibra`. El gremio no se ve: lo sortea el servidor.
2. **Nadie comparte cara** mientras queden apariencias libres. La de quien deja la ciudad vuelve a estar disponible.
3. **Ningún valor pertenece a una sola apariencia**, porque la delataría sin investigar. Lo comprueba `pruebas/elenco.prueba.ts`.
4. **No se admiten fotos de personas reales** sin su consentimiento escrito.

## Cambiar o añadir imágenes

El navegador guarda estos archivos durante un año. Para sustituir una imagen, usa un identificador nuevo o cambia el nombre de la carpeta. Los originales miden unos 500 píxeles de alto: bastan para la ciudad, pero no para primeros planos ni para el motor de cine.
