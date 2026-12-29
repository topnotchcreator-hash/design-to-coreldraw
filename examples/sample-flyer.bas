Attribute VB_Name = "DesignToCorel"
' Made with Design to CorelDRAW, a free tool by James Paul from Top Notch Creator
' https://www.topnotchcreator.com
' https://github.com/topnotchcreator-hash/design-to-coreldraw
' This credit is only in the macro. Nothing is added to your design.
' How to use: in CorelDRAW press Alt+F11, choose File > Import File, pick this file,
' click inside the Sub BuildDesign below, then press F5.
' It opens a NEW document. It does not change any file you already have open.

Private doc As Object, lyr As Object, crv As Object, sp As Object
Private s As Object
Private t As String, problems As String
Private ox As Double, oy As Double

Public Sub BuildDesign()
    problems = ""
    On Error GoTo Failed
    Set doc = CreateDocument()
    doc.Unit = cdrMillimeter
    doc.ReferencePoint = cdrTopLeft
    doc.ActivePage.SetSize 148, 210
    Set lyr = doc.ActiveLayer
    DC_FindOrigin
    DC_CheckFonts Array("Arial")
    DC_Part1
    doc.ClearSelection
    If problems = "" Then
        MsgBox "Design ready. Click any text with the Text tool to edit it." & vbCr & vbCr & "Free tool by Top Notch Creator, www.topnotchcreator.com", vbInformation, "Design to CorelDRAW"
    Else
        MsgBox "Design ready, but please check:" & vbCr & problems, vbExclamation, "Design to CorelDRAW"
    End If
    Exit Sub
Failed:
    MsgBox "The macro stopped: " & Err.Description, vbCritical, "Design to CorelDRAW"
End Sub

Private Sub DC_Part1()
    Set s = DC_Rect(0, 0, 148, 210, 0)
    DC_Fill s, DC_Rgb(244, 235, 221, False)
    DC_NoOutline s
    DC_Name s, "Background"

    DC_PathStart
    DC_MoveTo 0, 77
    DC_CurveTo 86, 74, 33, 91, 62, 85
    DC_CurveTo 148, 79, 110, 63, 129, 63
    DC_LineTo 148, 0
    DC_LineTo 0, 0
    DC_ClosePath
    Set s = DC_PathEnd()
    DC_Fill s, DC_Rgb(23, 68, 59, False)
    DC_NoOutline s
    DC_Name s, "Hill"

    Set s = DC_Ellipse(113, 109, 20.5, 20.5)
    DC_Fill s, DC_Rgb(226, 96, 44, False)
    DC_NoOutline s
    DC_Name s, "Sun"

    DC_PathStart
    DC_MoveTo 94, 109
    DC_LineTo 127, 109
    DC_LineTo 127, 96
    DC_CurveTo 114, 83, 127, 88.82, 121.18, 83
    DC_LineTo 107, 83
    DC_CurveTo 94, 96, 99.82, 83, 94, 88.82
    DC_ClosePath
    Set s = DC_PathEnd()
    DC_Fill s, DC_Rgb(255, 255, 255, False)
    DC_NoOutline s
    DC_Name s, "Cup body"

    DC_PathStart
    DC_MoveTo 127, 104.5
    DC_LineTo 129.8, 104.5
    DC_CurveTo 136, 98.3, 133.224, 104.5, 136, 101.724
    DC_CurveTo 129.8, 92.1, 136, 94.876, 133.224, 92.1
    DC_LineTo 126.4, 92.1
    Set s = DC_PathEnd()
    DC_NoFill s
    DC_Outline s, 2.6, DC_Rgb(255, 255, 255, False)
    DC_Name s, "Cup handle"

    Set s = DC_Rect(89, 78.4, 43, 2.4, 1.2)
    DC_Fill s, DC_Rgb(255, 255, 255, False)
    DC_NoOutline s
    DC_Name s, "Saucer"

    Set s = DC_Ellipse(14.8, 195, 2.8, 2.8)
    DC_Fill s, DC_Rgb(226, 96, 44, False)
    DC_NoOutline s
    DC_Name s, "Logo mark"

    t = "Harmattan Coffee"
    Set s = DC_Text(19.6, 197.59, 66.134, 191.92, t, "Arial", 11.906, cdrBoldFontStyle, cdrLeftAlignment, 0)
    DC_Fill s, DC_Rgb(23, 68, 59, False)
    DC_Name s, "Logo name"

    t = "Slow" & vbCr & "mornings."
    Set s = DC_Text(12, 177.86, 131.168, 134.08, t, "Arial", 53.291, cdrBoldFontStyle, cdrLeftAlignment, 52.157)
    DC_Fill s, DC_Rgb(23, 68, 59, False)
    DC_Name s, "Headline"

    t = "Fresh coffee and warm bread," & vbCr & "served from 7am until" & vbCr
    t = t & "the last loaf is gone."
    Set s = DC_Text(12, 133.18, 88.732, 114.84, t, "Arial", 12.472, cdrNormalFontStyle, cdrLeftAlignment, 17.575)
    DC_Fill s, DC_Rgb(59, 59, 54, False)
    DC_Name s, "Intro"

    t = "Any cup for " & ChrW(8358) & "1,500"
    Set s = DC_Text(12, 60.12, 127.172, 47.16, t, "Arial", 27.213, cdrBoldFontStyle, cdrLeftAlignment, 0)
    DC_Fill s, DC_Rgb(255, 255, 255, False)
    DC_Name s, "Offer"

    t = "Saturday and Sunday only. Bring this flyer and your" & vbCr & "second cup is free. One flyer per person."
    Set s = DC_Text(12, 44.99, 135.994, 33.32, t, "Arial", 11.906, cdrNormalFontStyle, cdrLeftAlignment, 17.008)
    DC_Fill s, DC_Rgb(244, 235, 221, False)
    DC_Name s, "Details"

    Set s = DC_Line(12, 25, 136, 25)
    DC_NoFill s
    DC_Outline s, 0.6, DC_Rgb(226, 96, 44, False)
    DC_Name s, "Rule"

    t = "12 Example Street, Abuja"
    Set s = DC_Text(12, 19.61, 68.314, 14.48, t, "Arial", 10.772, cdrNormalFontStyle, cdrLeftAlignment, 0)
    DC_Fill s, DC_Rgb(255, 255, 255, False)
    DC_Name s, "Address"

    t = "0800 000 0000"
    Set s = DC_Text(101.162, 19.61, 136, 14.48, t, "Arial", 10.772, cdrBoldFontStyle, cdrRightAlignment, 0)
    DC_Fill s, DC_Rgb(255, 255, 255, False)
    DC_Name s, "Phone"
End Sub

' ---------- helpers ----------

Private Sub DC_Note(ByVal msg As String)
    If InStr(problems, msg) = 0 Then problems = problems & vbCr & "- " & msg
End Sub

Private Sub DC_FindOrigin()
    ox = 0
    oy = 0
    On Error Resume Next
    ox = doc.ActivePage.LeftX
    oy = doc.ActivePage.BottomY
End Sub

Private Sub DC_CheckFonts(ByVal wanted As Variant)
    Dim i As Long, j As Long, n As Long, found As Boolean, f As String
    On Error Resume Next
    n = 0
    n = Application.FontList.Count
    If n = 0 Then Exit Sub
    For i = LBound(wanted) To UBound(wanted)
        found = False
        For j = 1 To n
            f = ""
            f = Application.FontList(j)
            If LCase(f) = LCase(wanted(i)) Then
                found = True
                Exit For
            End If
        Next j
        If Not found Then DC_Note "Font not installed: " & wanted(i)
    Next i
End Sub

Private Function DC_Rgb(ByVal r As Long, ByVal g As Long, ByVal b As Long, ByVal toCmyk As Boolean) As Object
    Dim c As Object
    Set c = CreateRGBColor(r, g, b)
    If toCmyk Then c.ConvertToCMYK
    Set DC_Rgb = c
End Function

Private Function DC_Cmyk(ByVal c As Long, ByVal m As Long, ByVal y As Long, ByVal k As Long) As Object
    Set DC_Cmyk = CreateCMYKColor(c, m, y, k)
End Function

Private Function DC_Rect(ByVal x As Double, ByVal y As Double, ByVal w As Double, ByVal h As Double, ByVal r As Double) As Object
    If r > 0 Then
        Set DC_Rect = lyr.CreateRectangle2(ox + x, oy + y, w, h, r, r, r, r)
    Else
        Set DC_Rect = lyr.CreateRectangle2(ox + x, oy + y, w, h)
    End If
End Function

Private Function DC_Ellipse(ByVal cx As Double, ByVal cy As Double, ByVal rx As Double, ByVal ry As Double) As Object
    Set DC_Ellipse = lyr.CreateEllipse2(ox + cx, oy + cy, rx, ry)
End Function

Private Function DC_Line(ByVal x1 As Double, ByVal y1 As Double, ByVal x2 As Double, ByVal y2 As Double) As Object
    Set DC_Line = lyr.CreateLineSegment(ox + x1, oy + y1, ox + x2, oy + y2)
End Function

Private Sub DC_PathStart()
    Set crv = CreateCurve(doc)
End Sub

Private Sub DC_MoveTo(ByVal x As Double, ByVal y As Double)
    Set sp = crv.CreateSubPath(ox + x, oy + y)
End Sub

Private Sub DC_LineTo(ByVal x As Double, ByVal y As Double)
    sp.AppendLineSegment ox + x, oy + y
End Sub

Private Sub DC_CurveTo(ByVal x As Double, ByVal y As Double, ByVal c1x As Double, ByVal c1y As Double, ByVal c2x As Double, ByVal c2y As Double)
    sp.AppendCurveSegment2 ox + x, oy + y, ox + c1x, oy + c1y, ox + c2x, oy + c2y
End Sub

Private Sub DC_ClosePath()
    sp.Closed = True
End Sub

Private Function DC_PathEnd() As Object
    Set DC_PathEnd = lyr.CreateCurve(crv)
End Function

Private Function DC_Text(ByVal l As Double, ByVal tp As Double, ByVal r As Double, ByVal b As Double, ByVal txt As String, ByVal fnt As String, ByVal sz As Double, ByVal sty As Long, ByVal algn As Long, ByVal leading As Double) As Object
    Dim q As Object, i As Long, over As Boolean
    Set q = lyr.CreateParagraphText(ox + l, oy + tp, ox + r, oy + b, txt)
    On Error Resume Next
    q.Text.Story.Font = fnt
    q.Text.Story.Size = sz
    q.Text.Story.Style = sty
    If Err.Number <> 0 Then DC_Note "Check the font and weight of: " & Left(txt, 25)
    Err.Clear
    q.Text.Story.Alignment = algn
    If leading > 0 Then
        q.Text.Story.LineSpacingType = cdrPointLineSpacing
        q.Text.Story.LineSpacing = leading
    End If
    If Err.Number <> 0 Then DC_Note "Check the alignment and line spacing of: " & Left(txt, 25)
    Err.Clear
    ' Make the frame taller if the words do not fit.
    For i = 1 To 20
        over = False
        over = q.Text.Overflow
        If Not over Then Exit For
        q.SizeHeight = q.SizeHeight * 1.12
    Next i
    If over Then DC_Note "Text does not fit its box: " & Left(txt, 25)
    Set DC_Text = q
End Function

Private Sub DC_Fill(ByVal q As Object, ByVal c As Object)
    q.Fill.ApplyUniformFill c
End Sub

Private Sub DC_NoFill(ByVal q As Object)
    q.Fill.ApplyNoFill
End Sub

Private Sub DC_Gradient(ByVal q As Object, ByVal c1 As Object, ByVal c2 As Object, ByVal ang As Double)
    On Error Resume Next
    q.Fill.ApplyFountainFill c1, c2, cdrLinearFountainFill, ang
    If Err.Number <> 0 Then
        Err.Clear
        q.Fill.ApplyUniformFill c1
        DC_Note "A gradient was replaced with a flat colour."
    End If
End Sub

Private Sub DC_Outline(ByVal q As Object, ByVal w As Double, ByVal c As Object)
    q.Outline.Width = w
    q.Outline.Color.CopyAssign c
End Sub

Private Sub DC_NoOutline(ByVal q As Object)
    q.Outline.SetNoOutline
End Sub

Private Sub DC_Opacity(ByVal q As Object, ByVal pct As Long)
    On Error Resume Next
    q.Transparency.ApplyUniformTransparency pct
    If Err.Number <> 0 Then DC_Note "Some transparency could not be applied."
End Sub

Private Sub DC_Rotate(ByVal q As Object, ByVal ang As Double, ByVal cx As Double, ByVal cy As Double)
    On Error Resume Next
    q.RotateEx ang, ox + cx, oy + cy
    If Err.Number <> 0 Then DC_Note "Some rotated text needs turning by hand."
End Sub

Private Sub DC_Name(ByVal q As Object, ByVal nm As String)
    On Error Resume Next
    q.Name = nm
End Sub
