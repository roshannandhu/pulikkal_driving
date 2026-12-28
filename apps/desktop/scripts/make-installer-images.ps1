# Regenerates the NSIS installer images from the school logo.
#   powershell -ExecutionPolicy Bypass -File apps/desktop/scripts/make-installer-images.ps1
# Output (24-bit BMP, the sizes the Tauri 2 config schema recommends):
#   src-tauri/installer/header.bmp   150 x 57   (bundle.windows.nsis.headerImage)
#   src-tauri/installer/sidebar.bmp  164 x 314  (bundle.windows.nsis.sidebarImage)
# The logo is only scaled, never redrawn. Pass -PreviewDir <folder> to also write PNG copies.
param([string]$PreviewDir = '')

Add-Type -AssemblyName System.Drawing
$root = Split-Path -Parent $PSScriptRoot
$logo = [System.Drawing.Image]::FromFile((Join-Path $root 'src-tauri\icons\icon.png'))
$outDir = Join-Path $root 'src-tauri\installer'
New-Item -ItemType Directory -Force $outDir | Out-Null

$black = [System.Drawing.ColorTranslator]::FromHtml('#111318')
$red = New-Object System.Drawing.SolidBrush ([System.Drawing.ColorTranslator]::FromHtml('#D91E2A'))
$white = [System.Drawing.Brushes]::White
$grey = New-Object System.Drawing.SolidBrush ([System.Drawing.ColorTranslator]::FromHtml('#A1A1AA'))

function New-Canvas([int]$w, [int]$h) {
  $bmp = New-Object System.Drawing.Bitmap $w, $h, ([System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAlias
  $g.Clear($black)
  return $bmp, $g
}

function Save-Canvas($bmp, $g, [string]$name) {
  $g.Dispose()
  $bmp.Save((Join-Path $outDir "$name.bmp"), [System.Drawing.Imaging.ImageFormat]::Bmp)
  if ($PreviewDir) { $bmp.Save((Join-Path $PreviewDir "$name.png"), [System.Drawing.Imaging.ImageFormat]::Png) }
  $bmp.Dispose()
}

$centre = New-Object System.Drawing.StringFormat
$centre.Alignment = [System.Drawing.StringAlignment]::Center

# Header: logo (square, 45 px) centred, red line along the bottom.
$bmp, $g = New-Canvas 150 57
$g.DrawImage($logo, 52, 4, 46, 46)
$g.FillRectangle($red, 0, 54, 150, 3)
Save-Canvas $bmp $g 'header'

# Sidebar: logo (square, 132 px), name, red band at the bottom.
$bmp, $g = New-Canvas 164 314
$g.DrawImage($logo, 16, 40, 132, 132)
$title = New-Object System.Drawing.Font 'Segoe UI', 13, ([System.Drawing.FontStyle]::Bold), ([System.Drawing.GraphicsUnit]::Pixel)
$sub = New-Object System.Drawing.Font 'Segoe UI', 11, ([System.Drawing.FontStyle]::Regular), ([System.Drawing.GraphicsUnit]::Pixel)
$g.FillRectangle($red, 62, 190, 40, 3)
$g.DrawString('Pulikkal Motor', $title, $white, (New-Object System.Drawing.RectangleF 0, 202, 164, 20), $centre)
$g.DrawString('Driving School', $sub, $grey, (New-Object System.Drawing.RectangleF 0, 222, 164, 18), $centre)
$g.FillRectangle($red, 0, 306, 164, 8)
Save-Canvas $bmp $g 'sidebar'

$logo.Dispose()
Write-Output "Wrote header.bmp and sidebar.bmp to $outDir"
