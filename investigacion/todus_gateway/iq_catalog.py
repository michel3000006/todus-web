"""Catálogo y constructor genérico de los 78 IQs XMPP de ToDus."""
from __future__ import annotations

import xml.etree.ElementTree as ET
from collections.abc import Iterable
from dataclasses import dataclass
from typing import Any

from .errors import NotFoundError


@dataclass(frozen=True)
class FieldSpec:
    name: str
    type: str = "string"
    required: bool = False
    description: str = ""
    example: Any = None


@dataclass(frozen=True)
class IQSpec:
    key: str
    namespace: str
    element: str = "query"
    group: str = "misc"
    description: str = ""
    getters: tuple[str, ...] = ()
    fields: tuple[FieldSpec, ...] = ()
    iq_type: str = "get"
    target: str = "server"
    verified: bool = False
    available: bool = True
    notes: str = ""


def _f(name: str, type_: str = "string", required: bool = False, description: str = "", example: Any = None) -> FieldSpec:
    return FieldSpec(name=name, type=type_, required=required, description=description, example=example)


_F = _f


IQ_SPECS: tuple[IQSpec, ...] = (
    # -- block -------------------------------------------------------------
    IQSpec(
        "block/BlockUserIQ", "todus:block:set", group="blocks", iq_type="set",
        description="Bloquea a un usuario.",
        getters=("getCode", "getUser"),
        fields=(_F("username", required=True, description="Usuario a bloquear.", example="5358548838"),),
        verified=True,
        notes=(
            "Verificado en vivo con una cuenta sin contactos: el servidor responde "
            "ERR_BLOCK_BAD_REQUEST; probablemente exige que el usuario esté en el roster."
        ),
    ),
    IQSpec(
        "block/GetBlockListIQ", "todus:block:get:2", group="blocks",
        description="Lista de usuarios bloqueados.",
        getters=("getBlock", "getCode"), verified=True,
    ),
    IQSpec(
        "block/GetBlockListPaginatedIQ", "todus:block:get:3", group="blocks",
        description="Lista paginada de bloqueados.",
        getters=("getBlock", "getCode", "getLimit", "getOffset"),
        fields=(_F("limit", "int", description="Límite."), _F("offset", "int", description="Offset.")),
        verified=True,
    ),
    IQSpec(
        "block/UnBlockUserIQ", "todus:block:unset:2", group="blocks", iq_type="set",
        description="Desbloquea a un usuario.",
        getters=("getCode", "getUser"),
        fields=(_F("username", required=True, description="Usuario a desbloquear.", example="5358548838"),),
        verified=True,
        notes="En una cuenta sin bloqueos el servidor responde ERR_BLOCK_BAD_REQUEST.",
    ),
    # -- call --------------------------------------------------------------
    IQSpec(
        "call/CallStatusIQ", "todus:call:status", group="calls", iq_type="set",
        description="Notifica el estado de una llamada.",
        getters=("getContent", "getFromUser", "getStatus", "getToUser"),
        fields=(
            _F("fromUser", required=True, description="Usuario origen."),
            _F("toUser", required=True, description="Usuario destino."),
            _F("status", required=True, description="Estado de la llamada."),
            _F("content", description="Contenido adicional."),
        ),
    ),
    IQSpec(
        "call/GetCredentialsIQ", "todus:turn:cred", group="calls",
        description="Obtiene credenciales TURN para llamadas.",
        getters=("getTurnCredentials",), verified=True,
    ),
    # -- channels ----------------------------------------------------------
    IQSpec(
        "channels/AddSubsToChannelIQ", "todus:ch:add_subs", group="channels", iq_type="set",
        description="Añade suscriptores a un canal.",
        getters=("getLink", "getSubs"),
        fields=(_F("link", required=True, description="Enlace del canal."), _F("subs", description="Suscriptores.")),
        available=False, notes="El servicio ch.im.todus.cu no resuelve por DNS.",
    ),
    IQSpec(
        "channels/ChannelInfoIQById", "todus:ch:info:id", group="channels",
        description="Información de un canal por ID.",
        getters=("getChannelInfo", "getId"),
        fields=(_F("channel", required=True, description="ID del canal."),),
        target="channel", available=False, notes="Servicio de canales no desplegado.",
    ),
    IQSpec(
        "channels/ChannelInfoIQByLink", "todus:ch:info:link:v2", group="channels",
        description="Información de un canal por enlace.",
        getters=("getChannelInfo", "getLink"),
        fields=(_F("link", required=True, description="Enlace del canal."),),
        target="channel", available=False, notes="Servicio de canales no desplegado.",
    ),
    IQSpec(
        "channels/CreateChannelIQ", "todus:ch:create", group="channels", iq_type="set",
        description="Crea un canal.",
        getters=("getChId", "getDesc", "getLink", "getName", "getPicture", "getPub", "getSubs"),
        fields=(_F("channel", required=True, description="Username del canal."), _F("config", description="Configuración.")),
        target="channel", available=False,
    ),
    IQSpec(
        "channels/DeletePubFromChannelIQ", "todus:ch:delpub", group="channels", iq_type="set",
        description="Borra publicaciones de un canal.",
        getters=("getChId", "getPublIDs"),
        fields=(_F("channel", required=True, description="ID del canal."), _F("publIds", description="IDs de publicaciones.")),
        target="channel", available=False,
    ),
    IQSpec(
        "channels/DeleteSubscriberChannelIQ", "todus:ch:removesubscriber", group="channels", iq_type="set",
        description="Elimina un suscriptor de un canal.",
        getters=("getChId", "getSub"),
        fields=(_F("channel", required=True, description="ID del canal."), _F("sub", required=True, description="Suscriptor.")),
        target="channel", available=False,
    ),
    IQSpec(
        "channels/DemoteAdminChannelIQ", "todus:ch:demote", group="channels", iq_type="set",
        description="Degrada a un administrador de canal.",
        getters=("getChId", "getSub"),
        fields=(_F("channel", required=True, description="ID del canal."), _F("sub", required=True, description="Administrador.")),
        target="channel", available=False,
    ),
    IQSpec(
        "channels/EditAdminRightsIQ", "todus:ch:update:rights", group="channels", iq_type="set",
        description="Cambia los derechos de un administrador de canal.",
        getters=("getChId", "getRights", "getSub"),
        fields=(_F("channel", required=True, description="ID del canal."), _F("sub", required=True, description="Administrador."), _F("rights", description="Derechos.")),
        target="channel", available=False,
    ),
    IQSpec(
        "channels/EditInfoChannelIQ", "todus:ch:edit", group="channels", iq_type="set",
        description="Edita la información de un canal.",
        getters=("getId", "getLink", "getName", "getProfilePhoto", "getProfilePhotoThumb", "getPublic", "getSubject"),
        fields=(
            _F("channel", required=True, description="ID del canal."),
            _F("name", description="Nombre."),
            _F("subject", description="Asunto."),
            _F("profilePhoto", description="Foto."),
            _F("profilePhotoThumb", description="Miniatura."),
            _F("public", "bool", description="Visibilidad."),
        ),
        target="channel", available=False,
    ),
    IQSpec(
        "channels/EditPubChannelIQ", "todus:ch:edit:pub", group="channels", iq_type="set",
        description="Edita una publicación de canal.",
        getters=("getChId", "getPub", "getPublID"),
        fields=(_F("channel", required=True, description="ID del canal."), _F("publ", description="Publicación."), _F("publId", description="ID de publicación.")),
        target="channel", available=False,
    ),
    IQSpec(
        "channels/GetChannelAdminsIQ", "todus:ch:getadmins", group="channels",
        description="Lista los administradores de un canal.",
        getters=("getAdmins", "getId"),
        fields=(_F("channel", required=True, description="ID del canal."),),
        target="channel", available=False,
    ),
    IQSpec(
        "channels/GetChannelListIQ", "todus:ch:my_channels", group="channels",
        description="Lista los canales del usuario.",
        getters=("getChId",), target="channel", available=False,
    ),
    IQSpec(
        "channels/GetChannelListPaginatedIQ", "todus:ch:my_channels:2", group="channels",
        description="Lista paginada de canales del usuario.",
        getters=("getChId", "getLimit", "getOffset"),
        fields=(_F("limit", "int", description="Límite."), _F("offset", "int", description="Offset.")),
        target="channel", available=False,
    ),
    IQSpec(
        "channels/GetChannelSubscribersIQ", "todus:ch:getsubscribers:2", group="channels",
        description="Lista los suscriptores de un canal.",
        getters=("getId", "getLimit", "getOffset", "getSubscribers"),
        fields=(_F("channel", required=True, description="ID del canal."), _F("limit", "int"), _F("offset", "int")),
        target="channel", available=False,
    ),
    IQSpec(
        "channels/GetPubByIdIQ", "todus:ch:getpub:id", group="channels",
        description="Obtiene una publicación por ID.",
        getters=("getChId", "getPubEdited", "getPubId"),
        fields=(_F("channel", required=True, description="ID del canal."), _F("publId", required=True, description="ID de publicación.")),
        target="channel", available=False,
    ),
    IQSpec(
        "channels/GetPublicationsChannelIQ", "todus:ch:getpub", group="channels",
        description="Lista las publicaciones de un canal.",
        getters=("getId", "getLast_id", "getLimit", "getPubList"),
        fields=(_F("channel", required=True, description="ID del canal."), _F("last_id", description="Último ID."), _F("limit", "int")),
        target="channel", available=False,
    ),
    IQSpec(
        "channels/LeaveChannelIQ", "todus:ch:leave", group="channels", iq_type="set",
        description="Abandona un canal.",
        getters=("getChId",),
        fields=(_F("channel", required=True, description="ID del canal."),),
        target="channel", available=False,
    ),
    IQSpec(
        "channels/NotificationChannelEditedIQ", "todus:ch:updated_info", group="channels",
        description="Notificación de canal editado.",
        getters=("getCh", "getLink"), target="channel", available=False, iq_type="set",
    ),
    IQSpec(
        "channels/PromoteToAdminChannelIQ", "todus:ch:promote", group="channels", iq_type="set",
        description="Promueve a un administrador de canal.",
        getters=("getChId", "getRights", "getSub"),
        fields=(_F("channel", required=True, description="ID del canal."), _F("sub", required=True, description="Suscriptor."), _F("rights", description="Derechos.")),
        target="channel", available=False,
    ),
    IQSpec(
        "channels/PublishToChannelIQ", "todus:ch:publish", group="channels", iq_type="set",
        description="Publica en un canal.",
        getters=("getLink", "getPubl"),
        fields=(_F("publ", required=True, description="Publicación."), _F("link", required=True, description="Enlace del canal.")),
        target="channel", available=False,
    ),
    IQSpec(
        "channels/SubscribeToChannelIQ", "todus:ch:subscribe", group="channels", iq_type="set",
        description="Se suscribe a un canal.",
        getters=("getLink",),
        fields=(_F("link", required=True, description="Enlace del canal."),),
        target="channel", available=False,
    ),
    # -- error -------------------------------------------------------------
    IQSpec(
        "error/ToDusErrorIQ", "todus:error", element="error", group="misc",
        description="Elemento de error propio de ToDus (no es una petición).",
        getters=("getCode", "getMessage"), available=False,
    ),
    # -- groups ------------------------------------------------------------
    IQSpec(
        "groups/AddGroupMembersIQ", "td:g:add_occupant", group="groups", iq_type="set",
        description="Añade miembros a un grupo Muclight.",
        getters=("getCode", "getNewMembers"),
        fields=(_F("jid", required=True, description="JID del grupo."), _F("members", type_="list", required=True, description="JIDs a añadir.")),
        target="room", verified=False,
    ),
    IQSpec(
        "groups/AffiliationsChangeExtension", "x11", element="x", group="groups", iq_type="set",
        description="Extensión de cambio de afiliaciones (`x11`).",
        getters=("getAffiliations", "getPrevVersion", "getVersion"),
        target="room",
    ),
    IQSpec(
        "groups/ChangeGroupConfigsIQ", "x10", group="groups", iq_type="set",
        description="Cambia la configuración de un grupo.",
        target="room",
    ),
    IQSpec(
        "groups/ConfigurationsChangeExtension", "x10", element="x", group="groups",
        description="Extensión de cambio de configuración (`x10`).",
        getters=("getCustomConfigs", "getPrevVersion", "getRoomName", "getSubject", "getVersion"),
        target="room",
    ),
    IQSpec(
        "groups/CreateGroupIQ", "x16", group="groups", iq_type="set",
        description="Crea un grupo Muclight.",
        getters=("getCustomConfigs", "getNewOccupants", "getRoomName", "getSubject"),
        fields=(
            _F("roomName", required=True, description="Nombre del grupo."),
            _F("subject", description="Asunto."),
            _F("newOccupants", type_="list", description="JIDs iniciales."),
        ),
        target="muc",
    ),
    IQSpec(
        "groups/DemoteGroupAdminIQ", "td:g:demote", group="groups", iq_type="set",
        description="Degrada a un administrador de grupo.",
        getters=("getAdmin", "getCode"),
        fields=(_F("jid", required=True, description="JID del grupo."), _F("admin", required=True, description="JID del administrador.")),
        target="room",
    ),
    IQSpec(
        "groups/ExpelMemberFromGroupIQ", "x11", group="groups", iq_type="set",
        description="Expulsa miembros de un grupo (`x11`).",
        getters=("getAffiliations",),
        fields=(_F("jid", required=True, description="JID del grupo."), _F("members", type_="list", required=True, description="JIDs a expulsar.")),
        target="room",
    ),
    IQSpec(
        "groups/GetGroupListPaginatedIQ", "todus:muclight:my_mucs:2", group="groups",
        description="Lista paginada de grupos Muclight del usuario.",
        getters=("getLimit", "getMucs", "getOffset"),
        fields=(_F("limit", "int", description="Límite.", example=100), _F("offset", "int", description="Offset.", example=0)),
        target="muc", verified=True,
    ),
    IQSpec(
        "groups/GroupGetLinkIQ", "x14", group="groups",
        description="Obtiene el enlace de un grupo.",
        getters=("getLink",), target="room",
    ),
    IQSpec(
        "groups/GroupInfoByIdIQ", "td:g:info_by_id", group="groups",
        description="Información de un grupo por ID. Debe enviarse a la JID de la sala.",
        getters=("getMucInfo",),
        fields=(_F("id", description="UUID/localpart del grupo", example="19d3b7be-17af-42e5-ad53-e19fcf1b1b69"),),
        target="room", verified=True,
        notes="Enviado al host MUC devuelve INTERNAL_SERVER_ERROR; a una sala inexistente, NOT_FOUND.",
    ),
    IQSpec(
        "groups/GroupInfoIQByLink", "td:g:info_by_link", group="groups", iq_type="set",
        description="Información de un grupo por enlace.",
        getters=("getLinkId", "getMucInfo"),
        fields=(_F("link", required=True, description="Enlace/compartido del grupo."),),
        target="muc", verified=True,
        notes="Verificado en vivo: el servidor responde BAD_REQUEST con todos los payloads probados.",
    ),
    IQSpec(
        "groups/GroupMembersIQ", "x11", group="groups",
        description="Lista los miembros de un grupo. Debe enviarse a la JID de la sala.",
        getters=("getMembers",), target="room", verified=True,
    ),
    IQSpec(
        "groups/GroupSetLinkIQ", "x14", group="groups", iq_type="set",
        description="Fija el enlace de un grupo.",
        target="room",
    ),
    IQSpec(
        "groups/JoinGroupIQ", "td:g:join", group="groups", iq_type="set",
        description="Se une a un grupo mediante enlace.",
        getters=("getLink",),
        fields=(_F("link", required=True, description="Enlace de invitación.", example="https://chat.todus.cu/..."),),
        target="muc", verified=True,
        notes="Debe usarse type=set; con type=get el servidor responde bad-request.",
    ),
    IQSpec(
        "groups/LeaveGroupIQ", "x13", group="groups", iq_type="set",
        description="Abandona un grupo.",
        target="room",
    ),
    IQSpec(
        "groups/PromoteGroupAdminIQ", "td:g:promote", group="groups", iq_type="set",
        description="Promueve a un administrador de grupo.",
        getters=("getCode", "getMember"),
        fields=(_F("jid", required=True, description="JID del grupo."), _F("member", required=True, description="JID del miembro.")),
        target="room",
    ),
    # -- last --------------------------------------------------------------
    IQSpec(
        "last/LastIQ", "todus:last:2", group="misc",
        description="Última conexión de un usuario.",
        getters=("getLast", "getUid"),
        fields=(_F("uid", description="UID a consultar; si falta, el propio."),),
        verified=True,
    ),
    # -- near --------------------------------------------------------------
    IQSpec(
        "near/NearGetStatusIQ", "tnearp:status:get", group="near",
        description="Estado de participación en cercanía.",
        verified=True,
    ),
    IQSpec(
        "near/NearHideIQ", "tnearp:loc:hide", group="near", iq_type="set",
        description="Oculta la ubicación de cercanía.",
        getters=("getCode",), verified=True,
    ),
    IQSpec(
        "near/NearSetIQ", "tnearp:loc:set", group="near", iq_type="set",
        description="Publica la ubicación para cercanía.",
        getters=("getCode", "getLat", "getLon"),
        fields=(_F("lat", "float", required=True, description="Latitud."), _F("lon", "float", required=True, description="Longitud.")),
    ),
    IQSpec(
        "near/PeopleNearIQ", "tnearp:find", group="near",
        description="Busca personas cercanas.",
        getters=("getLimit", "getOffset", "getUsers"),
        fields=(_F("limit", "int", description="Límite."), _F("offset", "int", description="Offset.")),
    ),
    # -- offline -----------------------------------------------------------
    IQSpec(
        "offline/GetOfflineIQ", "t:offline", group="offline",
        description="Solicita los mensajes offline. Puede comportarse como long-poll.",
        verified=True,
        notes="En pruebas no respondió en 6 s; posible long-poll sin mensajes.",
    ),
    IQSpec(
        "offline/OfflineElement", "jc", element="todus_offline", group="offline",
        description="Elemento de mensaje offline (`stamp`).",
        getters=("getStamp",), available=False,
    ),
    IQSpec(
        "offline/SendOfflineIdIQ", "t:offline:del", group="offline", iq_type="set",
        description="Confirma/elimina un mensaje offline.",
        fields=(_F("message_id", required=True, description="ID del mensaje offline."),),
    ),
    # -- packet ------------------------------------------------------------
    IQSpec(
        "packet/Message", "", element="m", group="misc",
        description="Stanza de mensaje (no es un IQ). Usa /xmpp/sessions/{id}/messages/*.",
        getters=(
            "getBodies", "getBody", "getBodyLanguages", "getExtension", "getExtensions",
            "getId", "getSubject", "getSubjectLanguages", "getSubjects", "getThread",
        ),
        available=False,
    ),
    # -- privacy -----------------------------------------------------------
    IQSpec(
        "privacy/PrivacyAddGetIQ", "todus:group:privacy", group="privacy",
        description="Consulta la privacidad para añadirte a grupos.",
        getters=("getExceptions", "getWhoCan"), verified=True,
    ),
    IQSpec(
        "privacy/PrivacyAddUpdateIQ", "todus:group:privacy", group="privacy", iq_type="set",
        description="Actualiza la privacidad para añadirte a grupos.",
        getters=("getExceptions", "getWhoCan"),
        fields=(_F("who_can", required=True, description="Quién puede añadirte."), _F("exceptions", description="Excepciones.")),
        verified=True,
    ),
    IQSpec(
        "privacy/PrivacyGetIQ", "todus:privacy", group="privacy",
        description="Consulta la privacidad del perfil.",
        getters=("getInfo", "getLast", "getProfilePhoto"), verified=True,
    ),
    IQSpec(
        "privacy/PrivacyUpdateIQ", "todus:privacy", group="privacy", iq_type="set",
        description="Actualiza la privacidad del perfil.",
        getters=("getInfo", "getLast", "getProfilePhoto"),
        fields=(_F("info", description="Visibilidad de la información."), _F("last", description="Visibilidad de última conexión."), _F("profile_photo", description="Visibilidad de la foto.")),
        verified=True,
    ),
    # -- push --------------------------------------------------------------
    IQSpec(
        "push/ToDusPushIQ", "todus:fb:push", group="misc", iq_type="set",
        description="Registra/actualiza el token de push.",
        getters=("getId",),
        fields=(_F("id", required=True, description="Token/ID de push."),),
    ),
    # -- roster ------------------------------------------------------------
    IQSpec(
        "roster/RosterDeleteIQ", "todus:roster:delete", group="roster", iq_type="set",
        description="Elimina contactos del roster.",
        getters=("getContacts",),
        fields=(_F("contacts", type_="list", required=True, description="JIDs/usuarios a eliminar."),),
        notes="Formato de contactos no reconstruido; el servidor responde error con las variantes probadas.",
    ),
    IQSpec(
        "roster/RosterEditToDusIdIQ", "todus:users:updatetodusid", group="roster", iq_type="set",
        description="Cambia el toDusId del usuario.",
        getters=("getCode", "getToDusId"),
        fields=(_F("todus_id", required=True, description="Nuevo toDusId."),),
    ),
    IQSpec(
        "roster/RosterGetHashIQ", "todus:roster:hash", group="roster",
        description="Hash del roster.",
        getters=("getHash",), verified=True,
    ),
    IQSpec(
        "roster/RosterGetListPaginatedIQ", "todus:roster:list:2", group="roster",
        description="Lista paginada de contactos.",
        getters=("getContacts", "getLimit", "getOffset"),
        fields=(_F("limit", "int", description="Límite.", example=1000), _F("offset", "int", description="Offset.", example=0)),
        verified=True,
    ),
    IQSpec(
        "roster/RosterGetToDusIdIQ", "todus:users:gettodusid", group="roster",
        description="Obtiene el toDusId de un usuario.",
        getters=("getMinVersionAllowed", "getToDusId", "getUsername"),
        fields=(_F("username", required=True, description="Usuario a resolver."),),
        notes="Formato de petición no reconstruido: el servidor responde ERR_USER_BAD_REQUEST.",
    ),
    IQSpec(
        "roster/RosterGetUsersInfoIQ", "todus:users:getinfo", group="roster",
        description="Información de varios usuarios.",
        getters=("getNumbers", "getUsers"),
        fields=(_F("numbers", type_="list", required=True, description="Números/usuarios."),),
        notes="Formato de petición no reconstruido: el servidor responde ERR_USER_BAD_REQUEST.",
    ),
    IQSpec(
        "roster/RosterGetVersionIQ", "todus:users:getrosterversion", group="roster",
        description="Versión del roster.",
        getters=("getRosterVersion", "getUser"),
        fields=(_F("user", description="Usuario."),),
    ),
    IQSpec(
        "roster/RosterUpdateIQ", "todus:roster:update", group="roster", iq_type="set",
        description="Crea/actualiza contactos del roster.",
        getters=("getCode", "getContacts"),
        fields=(_F("contacts", type_="list", required=True, description="Contactos a actualizar."),),
        notes=(
            "Formato de contactos no reconstruido: `<item>` con atributos devuelve "
            "error; verificado en vivo. Sin este IQ no se pueden preparar contactos para probar block."
        ),
    ),
    IQSpec(
        "roster/RosterUpdateVersionIQ", "todus:users:updaterosterversion", group="roster", iq_type="set",
        description="Actualiza la versión del roster.",
        getters=("getCode", "getRosterVersion"),
        fields=(_F("roster_version", required=True, description="Nueva versión."),),
    ),
    # -- s3 ----------------------------------------------------------------
    IQSpec(
        "s3/GetUrlIQ", "todus:gurl", group="s3", iq_type="set",
        description="Resuelve una URL de descarga del S3.",
        getters=("getDu", "getStatus", "getUrl"),
        fields=(_F("du", required=True, description="Device/user id."), _F("url", required=True, description="URL a resolver.")),
        verified=True,
    ),
    IQSpec(
        "s3/PutUrlIQ", "todus:purl", group="s3", iq_type="set",
        description="Pide una URL prefirmada de subida.",
        getters=("getFileType", "getGet", "getPersistent", "getPut", "getRoom", "getSize", "getStatus"),
        fields=(
            _F("du", required=True, description="Device/user id."),
            _F("url", required=True, description="Ruta/URL."),
            _F("size", "int", required=True, description="Tamaño en bytes."),
            _F("room", required=True, description="Sala/chat."),
            _F("persistent", "bool", description="Persistente."),
            _F("server", description="Servidor."),
            _F("type", description="Tipo de fichero."),
        ),
        verified=True,
    ),
    # -- status ------------------------------------------------------------
    IQSpec(
        "status/DeleteStatusIQ", "td:status:delete", group="status", iq_type="set",
        description="Borra un estado.",
        getters=("getCode",),
        fields=(_F("status_id", required=True, description="ID del estado."),),
    ),
    IQSpec(
        "status/FollowIQ", "td:status:follow", group="status", iq_type="set",
        description="Sigue a un usuario.",
        getters=("getCode",),
        fields=(_F("uid", required=True, description="UID a seguir."),),
    ),
    IQSpec(
        "status/GetFollowInfoIQ", "td:status:follower:info", group="status",
        description="Información de seguimiento.",
        getters=("getCode", "getFollowsCount", "getState"),
        fields=(_F("uid", required=True, description="UID."),),
    ),
    IQSpec(
        "status/GetFollowersIQ", "td:status:followers", group="status",
        description="Lista de seguidores.",
        getters=("getError", "getFollowers", "getLimit", "getOffset", "getUid"),
        fields=(_F("uid", required=True, description="UID."), _F("limit", "int"), _F("offset", "int")),
        available=False,
        notes="Verificado en vivo: `No module is handling this query`.",
    ),
    IQSpec(
        "status/GetFollowingIQ", "td:status:following", group="status",
        description="Lista de seguidos.",
        getters=("getError", "getFollowing", "getLimit", "getOffset", "getUid"),
        fields=(_F("uid", required=True, description="UID."), _F("limit", "int"), _F("offset", "int")),
        available=False,
        notes="Verificado en vivo: `No module is handling this query`.",
    ),
    IQSpec(
        "status/GetStatusIQ", "td:status:get", group="status",
        description="Obtiene el estado de un usuario.",
        getters=("getCode", "getJsonStatusContent"),
        fields=(_F("uid", required=True, description="UID."),),
        available=False,
        notes="Verificado en vivo: `No module is handling this query`.",
    ),
    IQSpec(
        "status/PublishStatusIQ", "td:status:publish", group="status", iq_type="set",
        description="Publica un estado.",
        getters=("getCode",),
        fields=(_F("content", required=True, description="Contenido del estado."),),
    ),
    IQSpec(
        "status/UnFollowIQ", "td:status:unfollow", group="status", iq_type="set",
        description="Deja de seguir a un usuario.",
        getters=("getCode",),
        fields=(_F("uid", required=True, description="UID."),),
    ),
    # -- version -----------------------------------------------------------
    IQSpec(
        "version/GetUpdateInfoIQ", "todus:version:getupdateinfo", group="version",
        description="Información de actualización del cliente.",
        getters=(
            "getDownloadUrl", "getMinRequiredVersionCode", "getPackageName",
            "getPublishedAt", "getVersionCode", "getVersionName",
        ),
        verified=True,
    ),
)

_ALIASES: dict[str, IQSpec] = {}


def _register_aliases() -> None:
    for spec in IQ_SPECS:
        candidates = {
            spec.key,
            spec.key.lower(),
            spec.key.split("/")[-1],
            spec.key.split("/")[-1].lower(),
            spec.namespace,
            spec.namespace.lower(),
        }
        for candidate in candidates:
            if candidate and candidate not in _ALIASES:
                _ALIASES[candidate] = spec


_register_aliases()


def get_spec(key: str) -> IQSpec:
    spec = _ALIASES.get(key) or _ALIASES.get(key.lower())
    if spec is None:
        raise NotFoundError(
            f"IQ desconocido: {key!r}",
            extra={"hint": "consulta GET /catalog/iq"},
        )
    return spec


def catalog() -> dict[str, Any]:
    return {
        "total": len(IQ_SPECS),
        "iqs": [
            {
                "key": spec.key,
                "namespace": spec.namespace,
                "element": spec.element,
                "group": spec.group,
                "type": spec.iq_type,
                "target": spec.target,
                "verified": spec.verified,
                "available": spec.available,
                "description": spec.description,
                "getters": list(spec.getters),
                "fields": [
                    {
                        "name": f.name,
                        "type": f.type,
                        "required": f.required,
                        "description": f.description,
                        "example": f.example,
                    }
                    for f in spec.fields
                ],
                "notes": spec.notes,
            }
            for spec in IQ_SPECS
        ],
    }


def _escape(value: Any) -> str:
    return (
        str(value)
        .replace("&", "&amp;")
        .replace("<", "&lt;")
        .replace(">", "&gt;")
        .replace('"', "&quot;")
    )


def build_payload(
    spec: IQSpec,
    fields: Iterable[Any] | None = None,
    children_xml: str | None = None,
) -> str:
    if children_xml is not None:
        return f'<{spec.element} xmlns="{spec.namespace}">{children_xml}</{spec.element}>'
    parts: list[str] = []
    for field in fields or ():
        attributes = "".join(
            f' {name}="{_escape(value)}"' for name, value in (field.attributes or {}).items()
        )
        if field.value is None:
            parts.append(f"<{field.name}{attributes}/>")
        else:
            parts.append(
                f"<{field.name}{attributes}>{_escape(field.value)}</{field.name}>"
            )
    return f'<{spec.element} xmlns="{spec.namespace}">{"".join(parts)}</{spec.element}>'


def _local(tag: Any) -> str:
    if not isinstance(tag, str):
        return ""
    return tag.rsplit("}", 1)[-1]


def _namespace(tag: Any) -> str:
    if isinstance(tag, str) and tag.startswith("{"):
        return tag[1:].split("}", 1)[0]
    return ""


def serialize_node(element: ET.Element) -> dict[str, Any]:
    return {
        "name": _local(element.tag),
        "namespace": _namespace(element.tag),
        "attrs": dict(element.attrib),
        "text": (element.text or "").strip() or None,
        "children": [serialize_node(child) for child in element],
    }


def parse_response(element: ET.Element) -> dict[str, Any]:
    error: dict[str, Any] | None = None
    if element.get("type") == "error":
        to_dus: dict[str, str] = {}
        condition: str | None = None
        text: str | None = None
        for child in element.iter():
            local = _local(child.tag)
            if local == "error":
                continue
            if _namespace(child.tag) == "todus:error":
                to_dus = dict(child.attrib)
                continue
            if condition is None and child is not element and _local(element.tag) != local:
                condition = condition or local
            if local == "text" and child.text:
                text = child.text.strip()
        error = {
            "condition": condition,
            "text": text,
            "todus": to_dus,
        }
    return {
        "id": element.get("id"),
        "type": element.get("type"),
        "from_jid": element.get("from"),
        "to_jid": element.get("to"),
        "raw_xml": ET.tostring(element, encoding="unicode"),
        "attrs": dict(element.attrib),
        "children": [serialize_node(child) for child in element],
        "error": error,
    }


__all__ = [
    "IQ_SPECS",
    "FieldSpec",
    "IQSpec",
    "build_payload",
    "catalog",
    "get_spec",
    "parse_response",
    "serialize_node",
]
