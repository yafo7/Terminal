param([string] $Card = "$PSScriptRoot/card.json")
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$design=Get-Content -Raw -Encoding UTF8 -LiteralPath $Card | ConvertFrom-Json
$bitmap = [System.Drawing.Bitmap]::new(2496,1440)
$g=[System.Drawing.Graphics]::FromImage($bitmap)
$g.SmoothingMode='AntiAlias'
$g.Clear([System.Drawing.Color]::White)
$ink=[System.Drawing.SolidBrush]::new([System.Drawing.Color]::FromArgb(31,25,23))
function Write-CardLine ([string]$family,[string]$text,[int]$width,[int]$maxHeight,[int]$middle) {
    $face=[System.Drawing.FontFamily]::new($family)
    $path=[System.Drawing.Drawing2D.GraphicsPath]::new()
    $path.AddString($text,$face,0,400,[System.Drawing.PointF]::Empty,[System.Drawing.StringFormat]::GenericTypographic)
    $rect=$path.GetBounds()
    $ratio=[Math]::Min($width/$rect.Width,$maxHeight/$rect.Height)
    $matrix=[System.Drawing.Drawing2D.Matrix]::new($ratio,0,0,$ratio,(1248-($rect.X+$rect.Width/2)*$ratio),($middle-($rect.Y+$rect.Height/2)*$ratio))
    $path.Transform($matrix)
    $g.FillPath($ink,$path)
    $path.Dispose()
    $face.Dispose()
    $matrix.Dispose()
}
try {
    Write-CardLine $design.script $design.name 2120 440 580
    Write-CardLine $design.figures $design.number 439 147 993
    $pen=[System.Drawing.Pen]::new($ink,3)
    $g.DrawLine($pen,762,833,1734,833)
    foreach ($x in 762,1734) {$g.FillEllipse($ink,($x-12),821,24,24)}
    $bitmap.Save("$PSScriptRoot/impression.png",[System.Drawing.Imaging.ImageFormat]::Png)
    $pen.Dispose()
} finally {
    $ink.Dispose()
    $g.Dispose()
    $bitmap.Dispose()
}
