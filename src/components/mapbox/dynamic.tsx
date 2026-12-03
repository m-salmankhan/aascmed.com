import { css } from "@emotion/react";
import Color from "color";
import mapboxgl from "mapbox-gl";
import 'mapbox-gl/dist/mapbox-gl.css';
import { useState, useEffect, useRef, type MouseEvent, type FocusEvent } from "react";
import { createRoot } from "react-dom/client";
import { MapBoxProps } from ".";
import { colours, fontWeightBold } from "../../styles/theme";
import { stylesH5 } from "../headings";
import { Logo } from "../logo";
import { StaticMap } from "./static";
import { usePublicConfig } from "../../config/public-context";

const stylesMapPopUp = css`
  text-align: center;
  padding: 1em;
  
  svg {
    fill: ${colours.brandPrimary};
    width: 10em;
    height: 10em;
  }
`;

const stylesMapActivation = css`
    position: absolute;
    inset: 0;
    z-index: 1;
    display: grid;
    grid-template-rows: 1fr 1fr;
    place-items: end center;
    box-sizing: border-box;
    width: 100%;
    padding: 1rem;
    border: 0;
    background: transparent;
    color: #fff;
    font: inherit;
    font-size: 1.25rem;
    font-weight: ${fontWeightBold};
    cursor: pointer;
    touch-action: manipulation;
    -webkit-tap-highlight-color: transparent;

    &[data-confirm], &:focus-visible {
        background: linear-gradient(to top right,
            ${Color(colours.brandPrimary).darken(0.65).alpha(0.64).toString()},
            ${Color(colours.brandSecondary).darken(0.6).alpha(0.5).toString()});
    }

    span {
        margin-block-end: 2.75rem;
        text-shadow: 0 1px 3px ${colours.darkGreen};
    }

    &:focus-visible {
        outline: 2px solid ${colours.brandPrimary};
        outline-offset: -2px;
    }

    &:focus-visible span {
        display: block;
    }
`;

function addPopup(
    label: string,
    mapboxMap: mapboxgl.Map,
    longitude: number,
    latitude: number,
    popupRoots: Set<ReturnType<typeof createRoot>>,
): mapboxgl.Popup {
    const element = document.createElement('div');
    const root = createRoot(element);
    popupRoots.add(root);
    root.render(
        <div css={stylesMapPopUp}>
            <Logo />
            <div css={stylesH5}>{label}</div>
        </div>
    );

    const popup = new mapboxgl.Popup({ maxWidth: "50%", })
        .addTo(mapboxMap)
        .setLngLat([longitude, latitude])
        .setDOMContent(element);
    return popup;
}

export const MapBox = (props: MapBoxProps): React.ReactElement => {
    const { mapboxAccessToken } = usePublicConfig();
    const [jsEnabled, setJsEnabled] = useState(false);
    const [interaction, setInteraction] = useState<"desktop" | "locked" | "confirm" | "active">("desktop");
    const isMapLocked = interaction === "locked" || interaction === "confirm";

    useEffect(() => {
        const touchPointer = window.matchMedia("(pointer: coarse)");
        /** Require activation when touch is the primary input. */
        const updateInteraction = () => setInteraction(touchPointer.matches ? "locked" : "desktop");
        updateInteraction();
        touchPointer.addEventListener("change", updateInteraction);
        setJsEnabled(true);
        return () => touchPointer.removeEventListener("change", updateInteraction);
    }, []);

    const mapWrapper = useRef<HTMLDivElement | null>(null);
    const mapContainer = useRef<HTMLDivElement | null>(null);
    const map = useRef<mapboxgl.Map | null>(null);
    const [lng, setLng] = useState(props.longitude);
    const [lat, setLat] = useState(props.latitude);
    const [zoom, setZoom] = useState(props.zoom);


    useEffect(() => {
        if (!jsEnabled) return; // no way to show the interactive map without JS
        if (map.current) return; // initialize map only once
        if (!mapContainer.current) return; // requires container to be initialised

        const popupRoots = new Set<ReturnType<typeof createRoot>>();
        const mapboxMap = new mapboxgl.Map({
            container: mapContainer.current as HTMLElement,
            accessToken: mapboxAccessToken,
            style: 'mapbox://styles/mapbox/streets-v12',
            center: [lng, lat],
            zoom: zoom
        });
        map.current = mapboxMap;

        mapboxMap.on('move', () => {
            setLng(parseFloat(mapboxMap.getCenter().lng.toFixed(4)));
            setLat(parseFloat(mapboxMap.getCenter().lat.toFixed(4)));
            setZoom(parseFloat(mapboxMap.getZoom().toFixed(2)));
        });

        new mapboxgl.Marker({ color: '#1C5E38' })
            .setLngLat([props.longitude, props.latitude])
            .setPopup(addPopup(props.label, mapboxMap, props.longitude, props.latitude, popupRoots))
            .addTo(mapboxMap);

        return () => {
            mapboxMap.remove();
            popupRoots.forEach(root => root.unmount());
            popupRoots.clear();
            map.current = null;
        };
    }, [map, mapContainer, setLng, setLat, setZoom, jsEnabled, mapboxAccessToken]);

    useEffect(() => {
        const mapboxMap = map.current;
        if (!mapboxMap) return;
        // Keep attribution available while removing the canvas and marker from the tab order.
        mapboxMap.getCanvasContainer().inert = isMapLocked;
        if (interaction === "active") mapboxMap.getCanvas().focus({ preventScroll: true });
    }, [jsEnabled, mapboxAccessToken, isMapLocked, interaction]);

    useEffect(() => {
        if (interaction !== "confirm" && interaction !== "active") return;
        /** Re-lock the map when a pointer press moves outside it. */
        const handleOutsidePress = (event: PointerEvent) => {
            if (event.target instanceof Node && !mapWrapper.current?.contains(event.target)) {
                setInteraction("locked");
            }
        };
        document.addEventListener("pointerdown", handleOutsidePress, true);
        return () => document.removeEventListener("pointerdown", handleOutsidePress, true);
    }, [interaction]);

    /** Confirm touch activation with a second tap and activate immediately from the keyboard.
     * @param event - The native button activation.
     */
    const handleActivation = (event: MouseEvent<HTMLButtonElement>) => {
        setInteraction(interaction === "confirm" || event.detail === 0 ? "active" : "confirm");
    };

    /** Re-lock the map when keyboard focus moves to another element on the page.
     * @param event - The focus change within the map wrapper.
     */
    const handleBlur = (event: FocusEvent<HTMLDivElement>) => {
        if (interaction !== "desktop" && event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) {
            setInteraction("locked");
        }
    };

    if (jsEnabled) {
        const activationLabel = interaction === "confirm" ? "Tap again to interact" : "Interact with map";
        return (
            <div
                ref={mapWrapper}
                onBlur={handleBlur}
                className={`map-container ${props.className ?? ""}`}
                css={css({ height: "30em", position: "relative", isolation: "isolate" })}
            >
                <div ref={mapContainer} css={{ height: "100%" }} />
                {isMapLocked && (
                    <button
                        type="button"
                        css={stylesMapActivation}
                        onClick={handleActivation}
                        aria-label={activationLabel}
                        data-confirm={interaction === "confirm" || undefined}
                    >
                        <span hidden={interaction !== "confirm"}>{activationLabel}</span>
                    </button>
                )}
            </div>
        );
    }

    return (
        <StaticMap {...props} />
    )
}

