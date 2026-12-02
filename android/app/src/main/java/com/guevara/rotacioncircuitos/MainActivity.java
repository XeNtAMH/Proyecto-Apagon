package com.guevara.rotacioncircuitos;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // Debe registrarse antes de que BridgeActivity construya el puente.
        registerPlugin(CircuitWidgetPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
