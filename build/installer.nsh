!include "MUI2.nsh"
!include "nsDialogs.nsh"
!include "LogicLib.nsh"

Var TunnelCheckbox
Var TunnelEnabledState

; Custom Page to ask for Tunnel Settings
Page custom TunnelPage TunnelPageLeave

Function TunnelPage
    nsDialogs::Create 1018
    Pop $0

    ${If} $0 == error
        Abort
    ${EndIf}

    ${NSD_CreateLabel} 0 0 100% 24u "Configuración de Acceso Remoto"
    Pop $0

    ${NSD_CreateCheckbox} 0 30u 100% 10u "Habilitar Cloudflare Tunnel (Acceso Remoto Seguro)"
    Pop $TunnelCheckbox
    ${NSD_SetState} $TunnelCheckbox ${BST_CHECKED} ; Default to Checked (Enabled)

    ${NSD_CreateLabel} 15u 45u 90% 40u "Si se habilita, el kiosco será accesible remotamente para pagos y gestión. \nSi se deshabilita, solo funcionará con la configuración de subdominio estática o red local."
    Pop $0
    
    nsDialogs::Show
FunctionEnd

Function TunnelPageLeave
    ${NSD_GetState} $TunnelCheckbox $0
    ${If} $0 == ${BST_CHECKED}
        StrCpy $TunnelEnabledState "true"
    ${Else}
        StrCpy $TunnelEnabledState "false"
    ${EndIf}
    
    ; Write to file in the installation directory
    FileOpen $0 "$INSTDIR\tunnel_settings.json" w
    FileWrite $0 '{"enable_tunnel": $TunnelEnabledState}'
    FileClose $0
FunctionEnd
